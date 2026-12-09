// NBT VST PACK — LUTHIER: Extended Karplus-Strong / Waveguide Plucked String (AudioWorkletProcessor)
// 8 voices, exact fractional-delay tuning, pick-position comb filter, string stiffness allpass,
// 4-mode walnut acoustic body resonator, stereo imaging + natural room reverb.

class NbtLuthierProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.sr = typeof sampleRate === 'number' ? sampleRate : 48000;
    this.invSr = 1 / this.sr;
    this.frameCounter = 0;
    this.blockCount = 0;
    this.offlineMode = false;
    this.voiceAge = 0;
    this.rngState = 0x12345678;

    this.params = {
      pickPos: 0.19,
      brightness: 0.66,
      decay: 2.4,
      damping: 0.28,
      pluckHardness: 0.58,
      stiffness: 0.22,
      body: 0.65,
      bodySize: 1.0,
      stereoWidth: 0.52,
      space: 0.34,
    };
    this.smooth = {
      body: 0.65,
      bodySize: 1.0,
      stereoWidth: 0.52,
      space: 0.34,
    };

    this.pitchBend = 0;
    this.modWheel = 0;
    this.gateTarget = 1;
    this.gateEnv = 1;
    this.queue = [];
    this.queueIdx = 0;

    // Max delay line supports down to ~27 Hz (A0)
    this.maxDelay = Math.ceil(this.sr / 26) + 16;

    this.voices = [];
    for (let i = 0; i < 8; i++) {
      this.voices.push({
        active: false,
        note: -1,
        vel: 0,
        age: 0,
        freq: 220,
        line: new Float32Array(this.maxDelay),
        wIdx: 0,
        lpState: 0,
        apX1: 0, apY1: 0,
        stiffX1: 0, stiffY1: 0,
        dcX1: 0, dcY1: 0,
        released: false,
        energy: 0,
        pan: 0,
      });
    }

    // 4-mode acoustic walnut soundboard body resonator (coupled bandpass modes)
    this.bodyModes = [
      { baseFreq: 108, q: 7.5, gain: 0.42, z1L: 0, z2L: 0, z1R: 0, z2R: 0 },
      { baseFreq: 214, q: 9.0, gain: 0.48, z1L: 0, z2L: 0, z1R: 0, z2R: 0 },
      { baseFreq: 428, q: 11.0, gain: 0.34, z1L: 0, z2L: 0, z1R: 0, z2R: 0 },
      { baseFreq: 895, q: 10.0, gain: 0.24, z1L: 0, z2L: 0, z1R: 0, z2R: 0 },
    ];

    // Natural wood-room FDN reverb
    const baseLens = [0.0211, 0.0283, 0.0337, 0.0397];
    this.fdnBufs = baseLens.map((sec) => new Float32Array(Math.max(64, Math.round(sec * this.sr))));
    this.fdnIdx = [0, 0, 0, 0];
    this.fdnLp = [0, 0, 0, 0];

    this.dcX1L = 0; this.dcY1L = 0;
    this.dcX1R = 0; this.dcY1R = 0;
    this.lastReportedVoices = -1;

    this.port.onmessage = (e) => this._onMessage(e.data);
  }

  _rand() {
    // Deterministic xorshift32 PRNG for reproducible offline rendering
    let x = this.rngState | 0;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.rngState = x;
    return ((x >>> 0) / 4294967296) * 2 - 1;
  }

  _onMessage(msg) {
    if (!msg) return;
    if (msg.type === 'schedule' && Array.isArray(msg.events)) {
      this.offlineMode = true;
      this.queue = msg.events.slice().sort((a, b) => a.frame - b.frame);
      this.queueIdx = 0;
      this.port.postMessage({ type: 'scheduleAck' });
      return;
    }
    this._dispatchEvent(msg);
  }

  _dispatchEvent(msg) {
    switch (msg.type) {
      case 'noteOn':
        this._noteOn(msg.note | 0, typeof msg.velocity === 'number' ? msg.velocity : 0.8);
        break;
      case 'noteOff':
        this._noteOff(msg.note | 0);
        break;
      case 'allNotesOff':
        for (const v of this.voices) {
          if (v.active) v.released = true;
        }
        break;
      case 'param':
        if (msg.paramId in this.params && typeof msg.value === 'number') {
          this.params[msg.paramId] = msg.value;
        }
        break;
      case 'params':
        if (msg.params) {
          for (const k in msg.params) {
            if (k in this.params) this.params[k] = msg.params[k];
          }
        }
        break;
      case 'pitchBend':
        this.pitchBend = Math.max(-1, Math.min(1, msg.value || 0));
        break;
      case 'modWheel':
        this.modWheel = Math.max(0, Math.min(1, msg.value || 0));
        break;
      case 'gate':
        this.gateTarget = msg.value > 0.5 ? 1 : 0;
        break;
      case 'reset':
        this.frameCounter = 0;
        this.queueIdx = 0;
        this.rngState = 0x12345678;
        for (const v of this.voices) {
          v.active = false; v.line.fill(0); v.energy = 0;
          v.lpState = v.apX1 = v.apY1 = v.stiffX1 = v.stiffY1 = v.dcX1 = v.dcY1 = 0;
        }
        for (const m of this.bodyModes) { m.z1L = m.z2L = m.z1R = m.z2R = 0; }
        for (const b of this.fdnBufs) b.fill(0);
        this.fdnLp.fill(0);
        this.dcX1L = this.dcY1L = this.dcX1R = this.dcY1R = 0;
        break;
    }
  }

  _noteOn(note, vel) {
    let chosen = null;
    for (const v of this.voices) {
      if (v.active && v.note === note) { chosen = v; break; }
    }
    if (!chosen) {
      for (const v of this.voices) {
        if (!v.active) { chosen = v; break; }
      }
    }
    if (!chosen) {
      let bestScore = Infinity;
      for (const v of this.voices) {
        const score = (v.released ? 0 : 100) + v.energy * 100 + v.age * 0.0001;
        if (score < bestScore) { bestScore = score; chosen = v; }
      }
    }

    const freq = 440 * Math.pow(2, (note - 69) / 12);
    const period = Math.max(8, Math.min(this.maxDelay - 8, Math.round(this.sr / freq)));

    chosen.active = true;
    chosen.note = note;
    chosen.vel = Math.max(0.08, Math.min(1, vel));
    chosen.age = ++this.voiceAge;
    chosen.freq = freq;
    chosen.released = false;
    chosen.lpState = 0;
    chosen.apX1 = chosen.apY1 = 0;
    chosen.stiffX1 = chosen.stiffY1 = 0;
    chosen.dcX1 = chosen.dcY1 = 0;
    chosen.wIdx = period % this.maxDelay;
    chosen.energy = 1.0;
    chosen.pan = Math.max(-0.7, Math.min(0.7, (note - 60) * 0.026));

    // Synthesize plucked-string exciter burst directly into the delay line
    const p = this.params;
    const bright = Math.min(1, p.brightness + this.modWheel * 0.25);
    const hard = p.pluckHardness;
    const pickDelay = Math.max(1, Math.min(period - 1, Math.round(period * p.pickPos)));

    // 1. Generate pink-ish filtered noise + smooth triangular/cosine pluck displacement
    const exc = new Float32Array(period);
    let lp = 0;
    const excCut = 0.08 + bright * 0.78 * (0.45 + 0.55 * chosen.vel);
    const amp = 0.55 + 0.55 * chosen.vel;
    for (let k = 0; k < period; k++) {
      const n = this._rand();
      lp += (n - lp) * excCut;
      // Blend pure filtered noise (plectrum scrape) + smooth raised-cosine finger pulse
      const finger = Math.sin((Math.PI * 2 * k) / period) * 0.45;
      exc[k] = (lp * (0.45 + 0.55 * hard) + finger * (1 - hard * 0.6)) * amp;
    }

    // 2. Apply pick-position comb filter (subtracts delayed wave at pickPos * period)
    const line = chosen.line;
    line.fill(0);
    let mean = 0;
    for (let k = 0; k < period; k++) {
      const comb = exc[k] - exc[(k + period - pickDelay) % period] * 0.86;
      line[k] = comb;
      mean += comb;
    }
    mean /= period;
    // Remove DC from exciter burst & normalize gently
    let peak = 0;
    for (let k = 0; k < period; k++) {
      line[k] -= mean;
      const a = Math.abs(line[k]);
      if (a > peak) peak = a;
    }
    const norm = peak > 1e-5 ? (0.85 * amp) / peak : 1;
    for (let k = 0; k < period; k++) {
      line[k] *= norm;
    }
  }

  _noteOff(note) {
    for (const v of this.voices) {
      if (v.active && v.note === note) {
        v.released = true;
      }
    }
  }

  process(_inputs, outputs) {
    const out = outputs[0];
    if (!out || out.length === 0) return true;
    const outL = out[0];
    const outR = out[1] || out[0];
    const len = outL.length;

    const p = this.params;
    const sm = this.smooth;
    const sr = this.sr;
    const invSr = this.invSr;
    const TWO_PI = 6.28318530718;

    const bendMult = Math.pow(2, (this.pitchBend * 2) / 12);
    const gateCoeff = 1 - Math.exp(-1 / (sr * 0.004));
    const maxD = this.maxDelay;

    // Precompute acoustic body biquad bandpass coefficients for this block
    const sizeScale = 1 / Math.max(0.5, sm.bodySize);
    const modeCoeffs = this.bodyModes.map((m) => {
      const f = Math.min(sr * 0.35, m.baseFreq * sizeScale);
      const w0 = TWO_PI * f * invSr;
      const alpha = Math.sin(w0) / (2 * m.q);
      const a0 = 1 + alpha;
      return {
        b0: (alpha / a0) * m.gain * 3.2,
        a1: (-2 * Math.cos(w0)) / a0,
        a2: (1 - alpha) / a0,
      };
    });

    for (let i = 0; i < len; i++) {
      const curFrame = this.frameCounter + i;
      while (this.queueIdx < this.queue.length && this.queue[this.queueIdx].frame <= curFrame) {
        this._dispatchEvent(this.queue[this.queueIdx++]);
      }

      sm.body += (p.body - sm.body) * 0.004;
      sm.bodySize += (p.bodySize - sm.bodySize) * 0.003;
      sm.stereoWidth += (p.stereoWidth - sm.stereoWidth) * 0.004;
      sm.space += (p.space - sm.space) * 0.004;
      this.gateEnv += (this.gateTarget - this.gateEnv) * gateCoeff;

      let strL = 0;
      let strR = 0;

      const dampCoeff = 0.06 + (1 - p.damping) * 0.58; // higher = brighter loop filter
      const stiffA = p.stiffness * 0.35;

      for (let vi = 0; vi < 8; vi++) {
        const v = this.voices[vi];
        if (!v.active) continue;

        const freq = v.freq * bendMult;
        // Exact delay length minus ~0.5 sample phase delay of loop lowpass
        const exactDelay = Math.max(4, Math.min(maxD - 4, sr / freq - 0.5));
        const intDelay = exactDelay | 0;
        const frac = exactDelay - intDelay;

        // Read from delay line with linear + allpass fractional interpolation
        const rIdx0 = (v.wIdx - intDelay + maxD) % maxD;
        const rIdx1 = (rIdx0 - 1 + maxD) % maxD;
        const raw = v.line[rIdx0] * (1 - frac) + v.line[rIdx1] * frac;

        // Loop lowpass damping filter
        v.lpState += (raw - v.lpState) * dampCoeff;
        let filtered = v.lpState;

        // Subtle string stiffness allpass dispersion
        if (stiffA > 0.005) {
          const yStiff = -stiffA * filtered + v.stiffX1 + stiffA * v.stiffY1;
          v.stiffX1 = filtered;
          v.stiffY1 = yStiff;
          filtered = yStiff;
        }

        // Loop DC block
        const dcY = filtered - v.dcX1 + 0.997 * v.dcY1;
        v.dcX1 = filtered;
        v.dcY1 = dcY;

        // Compute frequency-accurate decay factor so low & high strings decay musically
        const effDecay = v.released ? Math.min(p.decay * 0.38, 0.55) : p.decay;
        const lossPerCycle = Math.pow(0.001, 1 / Math.max(1, effDecay * freq));
        const clampedLoss = Math.min(0.9985, Math.max(0.82, lossPerCycle));

        v.line[v.wIdx] = dcY * clampedLoss;
        v.wIdx = (v.wIdx + 1) % maxD;

        v.energy = v.energy * 0.9992 + Math.abs(dcY) * 0.0008;
        if (v.energy < 0.00018) {
          v.active = false;
          continue;
        }

        const pan = v.pan * sm.stereoWidth;
        const pL = 1 - Math.max(0, pan);
        const pR = 1 + Math.min(0, pan);
        strL += dcY * pL * 1.25;
        strR += dcY * pR * 1.25;
      }

      // Pass through 4-mode acoustic walnut soundboard body resonator
      let bodyL = 0;
      let bodyR = 0;
      for (let mi = 0; mi < 4; mi++) {
        const m = this.bodyModes[mi];
        const c = modeCoeffs[mi];
        const yL = c.b0 * strL + m.z1L;
        m.z1L = -c.a1 * yL + m.z2L;
        m.z2L = -c.b0 * strL - c.a2 * yL;

        const yR = c.b0 * strR + m.z1R;
        m.z1R = -c.a1 * yR + m.z2R;
        m.z2R = -c.b0 * strR - c.a2 * yR;

        bodyL += yL;
        bodyR += yR;
      }

      const dryL = strL * (1 - sm.body * 0.28) + bodyL * sm.body * 0.62;
      const dryR = strR * (1 - sm.body * 0.28) + bodyR * sm.body * 0.62;

      // Room FDN Space
      const fb = 0.5 + sm.space * 0.3;
      const r0 = this.fdnBufs[0][this.fdnIdx[0]];
      const r1 = this.fdnBufs[1][this.fdnIdx[1]];
      const r2 = this.fdnBufs[2][this.fdnIdx[2]];
      const r3 = this.fdnBufs[3][this.fdnIdx[3]];
      this.fdnLp[0] += (r0 - this.fdnLp[0]) * 0.5;
      this.fdnLp[1] += (r1 - this.fdnLp[1]) * 0.5;
      this.fdnLp[2] += (r2 - this.fdnLp[2]) * 0.5;
      this.fdnLp[3] += (r3 - this.fdnLp[3]) * 0.5;
      const d0 = this.fdnLp[0], d1 = this.fdnLp[1], d2 = this.fdnLp[2], d3 = this.fdnLp[3];
      const inM = (dryL + dryR) * 0.5;
      this.fdnBufs[0][this.fdnIdx[0]] = 0.5 * (d0 + d1 + d2 + d3) * fb + dryL * 0.5;
      this.fdnBufs[1][this.fdnIdx[1]] = 0.5 * (d0 - d1 + d2 - d3) * fb + dryR * 0.5;
      this.fdnBufs[2][this.fdnIdx[2]] = 0.5 * (d0 + d1 - d2 - d3) * fb + inM * 0.5;
      this.fdnBufs[3][this.fdnIdx[3]] = 0.5 * (d0 - d1 - d2 + d3) * fb - inM * 0.45;
      for (let c = 0; c < 4; c++) this.fdnIdx[c] = (this.fdnIdx[c] + 1) % this.fdnBufs[c].length;

      const wetMix = sm.space * 0.46;
      let sL = Math.tanh((dryL * (1 - sm.space * 0.18) + (d0 + d2) * 0.55 * wetMix) * 1.15) * this.gateEnv;
      let sR = Math.tanh((dryR * (1 - sm.space * 0.18) + (d1 + d3) * 0.55 * wetMix) * 1.15) * this.gateEnv;

      const yL = sL - this.dcX1L + 0.996 * this.dcY1L;
      this.dcX1L = sL; this.dcY1L = yL;
      const yR = sR - this.dcX1R + 0.996 * this.dcY1R;
      this.dcX1R = sR; this.dcY1R = yR;

      outL[i] = yL;
      if (outR !== outL) outR[i] = yR;
    }

    this.frameCounter += len;
    this.blockCount++;
    if (!this.offlineMode && (this.blockCount & 15) === 0) {
      let activeVoices = 0;
      for (const v of this.voices) if (v.active) activeVoices++;
      if (activeVoices !== this.lastReportedVoices) {
        this.lastReportedVoices = activeVoices;
        this.port.postMessage({ type: 'telemetry', activeVoices, currentStep: -1 });
      }
    }
    return true;
  }
}

if (typeof registerProcessor === 'function') {
  registerProcessor('nbt-luthier', NbtLuthierProcessor);
}
