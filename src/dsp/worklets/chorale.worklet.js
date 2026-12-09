// NBT VST PACK — CHORALE: Vocal Formant Choir Synthesizer (AudioWorkletProcessor)
// 8 voices, PolyBLEP glottal pulse source + aspirated breath noise, delayed natural vibrato,
// parallel 5-formant acoustic bandpass filter bank with continuous A-E-I-O-U vowel morphing,
// formant gender/character shift, 3-tap stereo choir ensemble chorus, cathedral FDN space.

class NbtChoraleProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.sr = typeof sampleRate === 'number' ? sampleRate : 48000;
    this.invSr = 1 / this.sr;
    this.frameCounter = 0;
    this.blockCount = 0;
    this.offlineMode = false;
    this.voiceAge = 0;
    this.rngState = 0x2468ace1;

    this.params = {
      vowel: 0.15,
      formantShift: 0,
      breath: 0.22,
      brightness: 0.58,
      vibratoRate: 5.2,
      vibratoDepth: 0.34,
      spread: 0.64,
      attack: 0.26,
      release: 0.85,
      space: 0.48,
    };
    this.smooth = {
      vowel: 0.15,
      formantShift: 0,
      breath: 0.22,
      brightness: 0.58,
      spread: 0.64,
      space: 0.48,
    };

    this.pitchBend = 0;
    this.modWheel = 0;
    this.gateTarget = 1;
    this.gateEnv = 1;
    this.queue = [];
    this.queueIdx = 0;

    // Acoustic singing vowel formant table (F1..F5 in Hz, Q, gain)
    // Order: 0=A ("ah"), 1=E ("eh"), 2=I ("ee"), 3=O ("oh"), 4=U ("oo")
    this.vowels = [
      { f: [730, 1090, 2440, 3400, 4400], q: [8.5, 11.0, 14.0, 15.0, 16.0], g: [1.0, 0.72, 0.34, 0.18, 0.09] },
      { f: [530, 1840, 2480, 3500, 4500], q: [9.0, 12.0, 14.5, 15.0, 16.0], g: [0.95, 0.68, 0.38, 0.18, 0.09] },
      { f: [270, 2290, 3010, 3700, 4600], q: [9.5, 13.5, 15.0, 16.0, 16.0], g: [0.92, 0.56, 0.36, 0.2, 0.1] },
      { f: [450, 800, 2550, 3300, 4200],  q: [9.0, 11.5, 14.0, 15.0, 16.0], g: [1.0, 0.66, 0.26, 0.15, 0.08] },
      { f: [310, 620, 2350, 3250, 4150],  q: [9.5, 12.0, 14.5, 15.0, 16.0], g: [1.0, 0.52, 0.22, 0.12, 0.06] },
    ];

    this.voices = [];
    for (let i = 0; i < 8; i++) {
      this.voices.push({
        active: false,
        note: -1,
        vel: 0,
        age: 0,
        freq: 220,
        phaseA: 0,
        phaseB: 0,
        env: 0,
        stage: 0, // 0=off, 1=atk, 2=sus, 3=rel
        vibPhase: i * 0.19,
        vibDelay: 0,
        glottalLp: 0,
        breathLp: 0,
        // 5 parallel formant SVF states (ic1eq, ic2eq)
        ic1: new Float64Array(5),
        ic2: new Float64Array(5),
        pan: 0,
      });
    }

    // Stereo 3-tap choir ensemble chorus
    this.ensLen = Math.max(1024, Math.round(this.sr * 0.045));
    this.ensBufL = new Float32Array(this.ensLen);
    this.ensBufR = new Float32Array(this.ensLen);
    this.ensWrite = 0;
    this.ensPh1 = 0;
    this.ensPh2 = 0.33;
    this.ensPh3 = 0.67;

    // Cathedral 4-ch Hadamard FDN reverb
    const baseLens = [0.0367, 0.0443, 0.0547, 0.0631];
    this.fdnBufs = baseLens.map((sec) => new Float32Array(Math.max(64, Math.round(sec * this.sr))));
    this.fdnIdx = [0, 0, 0, 0];
    this.fdnLp = [0, 0, 0, 0];

    this.dcX1L = 0; this.dcY1L = 0;
    this.dcX1R = 0; this.dcY1R = 0;
    this.lastReportedVoices = -1;

    this.port.onmessage = (e) => this._onMessage(e.data);
  }

  _rand() {
    let x = this.rngState | 0;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.rngState = x;
    return ((x >>> 0) / 4294967296) * 2 - 1;
  }

  _polyBlep(t, dt) {
    if (t < dt) {
      const x = t / dt;
      return x + x - x * x - 1;
    }
    if (t > 1 - dt) {
      const x = (t - 1) / dt;
      return x * x + x + x + 1;
    }
    return 0;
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
        for (const v of this.voices) if (v.active) v.stage = 3;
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
        this.rngState = 0x2468ace1;
        for (const v of this.voices) {
          v.active = false; v.env = 0; v.stage = 0; v.glottalLp = 0; v.breathLp = 0;
          v.ic1.fill(0); v.ic2.fill(0);
        }
        this.ensBufL.fill(0); this.ensBufR.fill(0);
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
      let best = Infinity;
      for (const v of this.voices) {
        const score = (v.stage === 3 ? 0 : 100) + v.env * 50 + v.age * 0.0001;
        if (score < best) { best = score; chosen = v; }
      }
    }

    chosen.active = true;
    chosen.note = note;
    chosen.vel = Math.max(0.1, Math.min(1, vel));
    chosen.age = ++this.voiceAge;
    chosen.freq = 440 * Math.pow(2, (note - 69) / 12);
    chosen.stage = 1;
    chosen.vibDelay = 0;
    chosen.pan = Math.max(-0.55, Math.min(0.55, (note - 60) * 0.022));
  }

  _noteOff(note) {
    for (const v of this.voices) {
      if (v.active && v.note === note && v.stage !== 3) {
        v.stage = 3;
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

    const atkInc = 1 / Math.max(16, p.attack * sr);
    const relCoeff = Math.exp(-4.2 / Math.max(32, p.release * sr));
    const vibDelayInc = 1 / (sr * 0.45);
    const vibRate = p.vibratoRate;
    const vibDepth = p.vibratoDepth;
    const bendMult = Math.pow(2, (this.pitchBend * 2) / 12);
    const gateCoeff = 1 - Math.exp(-1 / (sr * 0.004));
    const eLen = this.ensLen;

    // Pre-allocate block formant filter parameters (updated smoothly per sample via block coeffs)
    const fG = new Float64Array(5);
    const fK = new Float64Array(5);
    const fA1 = new Float64Array(5);
    const fA2 = new Float64Array(5);
    const fA3 = new Float64Array(5);
    const fGain = new Float64Array(5);

    for (let i = 0; i < len; i++) {
      const curFrame = this.frameCounter + i;
      while (this.queueIdx < this.queue.length && this.queue[this.queueIdx].frame <= curFrame) {
        this._dispatchEvent(this.queue[this.queueIdx++]);
      }

      sm.vowel += (p.vowel - sm.vowel) * 0.005;
      sm.formantShift += (p.formantShift - sm.formantShift) * 0.004;
      sm.breath += (p.breath - sm.breath) * 0.004;
      sm.brightness += (p.brightness - sm.brightness) * 0.004;
      sm.spread += (p.spread - sm.spread) * 0.004;
      sm.space += (p.space - sm.space) * 0.004;
      this.gateEnv += (this.gateTarget - this.gateEnv) * gateCoeff;

      // Update formant bank coeffs every 8 samples for butter-smooth vowel morphing with minimal CPU
      if ((i & 7) === 0) {
        const vPos = Math.max(0, Math.min(4, sm.vowel + this.modWheel * 2.5));
        const idxA = Math.min(3, vPos | 0);
        const idxB = idxA + 1;
        const frac = vPos - idxA;
        const vA = this.vowels[idxA];
        const vB = this.vowels[idxB];
        const shiftMult = Math.pow(2, sm.formantShift / 12);
        const airTilt = 0.55 + sm.brightness * 0.9;

        for (let m = 0; m < 5; m++) {
          // Logarithmic frequency interpolation sounds far more natural for vowels!
          const fm = vA.f[m] * Math.pow(vB.f[m] / vA.f[m], frac) * shiftMult;
          const clampedF = Math.max(120, Math.min(sr * 0.42, fm));
          const q = vA.q[m] + (vB.q[m] - vA.q[m]) * frac;
          const gVal = Math.tan(Math.PI * clampedF * invSr);
          const kVal = 1 / q;
          const a1 = 1 / (1 + gVal * (gVal + kVal));
          fG[m] = gVal;
          fK[m] = kVal;
          fA1[m] = a1;
          fA2[m] = gVal * a1;
          fA3[m] = gVal * fA2[m];
          const baseGain = vA.g[m] + (vB.g[m] - vA.g[m]) * frac;
          fGain[m] = baseGain * (m >= 2 ? airTilt : 1.0);
        }
      }

      let mixL = 0;
      let mixR = 0;
      const choirDetune = 0.0015 + sm.spread * 0.0065;

      for (let vi = 0; vi < 8; vi++) {
        const v = this.voices[vi];
        if (!v.active) continue;

        if (v.stage === 1) {
          v.env += atkInc;
          if (v.env >= 1) { v.env = 1; v.stage = 2; }
        } else if (v.stage === 3) {
          v.env *= relCoeff;
          if (v.env < 0.0003) {
            v.active = false;
            v.env = 0;
            v.stage = 0;
            continue;
          }
        }

        // Delayed organic vibrato
        if (v.vibDelay < 1) v.vibDelay = Math.min(1, v.vibDelay + vibDelayInc);
        v.vibPhase += (vibRate * (0.94 + vi * 0.017)) * invSr;
        if (v.vibPhase >= 1) v.vibPhase -= 1;
        const vibSemis = Math.sin(v.vibPhase * TWO_PI) * vibDepth * 0.42 * v.vibDelay;
        const f0 = v.freq * bendMult * Math.pow(2, vibSemis / 12);

        // Dual slightly-detuned glottal pulse sources (PolyBLEP saw shaped with glottal tilt LP)
        const dtA = Math.min(0.45, (f0 * (1 - choirDetune * 0.5)) * invSr);
        const dtB = Math.min(0.45, (f0 * (1 + choirDetune * 0.5)) * invSr);
        v.phaseA += dtA; if (v.phaseA >= 1) v.phaseA -= 1;
        v.phaseB += dtB; if (v.phaseB >= 1) v.phaseB -= 1;

        const sawA = 2 * v.phaseA - 1 - this._polyBlep(v.phaseA, dtA);
        const sawB = 2 * v.phaseB - 1 - this._polyBlep(v.phaseB, dtB);
        // Add subtle octave-sub warmth + soft glottal slope
        const rawGlot = (sawA + sawB) * 0.5;
        const glotCut = 0.14 + sm.brightness * 0.34;
        v.glottalLp += (rawGlot - v.glottalLp) * glotCut;

        // Aspirated breath noise
        const wn = this._rand();
        v.breathLp += (wn - v.breathLp) * 0.25;
        const breathSig = (wn - v.breathLp) * sm.breath * 0.32;

        const source = v.glottalLp * 0.92 + breathSig;

        // Parallel 5-Formant Cytomic SVF Bandpass Filter Bank
        let vocal = 0;
        for (let m = 0; m < 5; m++) {
          const ic1 = v.ic1[m];
          const ic2 = v.ic2[m];
          const v3 = source - ic2;
          const v1 = fA1[m] * ic1 + fA2[m] * v3;
          const v2 = ic2 + fA2[m] * ic1 + fA3[m] * v3;
          v.ic1[m] = 2 * v1 - ic1;
          v.ic2[m] = 2 * v2 - ic2;
          // Bandpass output is k * v1 (normalized resonance peak = 1.0)
          vocal += (fK[m] * v1) * fGain[m];
        }

        const gain = v.env * (0.42 + 0.58 * v.vel) * 1.24;
        const pL = 1 - Math.max(0, v.pan * sm.spread);
        const pR = 1 + Math.min(0, v.pan * sm.spread);
        mixL += vocal * gain * pL;
        mixR += vocal * gain * pR;
      }

      // 3-Tap Stereo Choir Ensemble Chorus
      this.ensPh1 = (this.ensPh1 + 0.58 * invSr) % 1;
      this.ensPh2 = (this.ensPh2 + 0.71 * invSr) % 1;
      this.ensPh3 = (this.ensPh3 + 0.89 * invSr) % 1;

      this.ensBufL[this.ensWrite] = mixL;
      this.ensBufR[this.ensWrite] = mixR;

      const d1 = (0.011 + 0.0042 * Math.sin(this.ensPh1 * TWO_PI)) * sr;
      const d2 = (0.016 + 0.0046 * Math.sin(this.ensPh2 * TWO_PI)) * sr;
      const d3 = (0.021 + 0.0041 * Math.sin(this.ensPh3 * TWO_PI)) * sr;

      const readTap = (buf, del) => {
        const pos = (this.ensWrite - del + eLen * 2) % eLen;
        const idx = pos | 0;
        const fr = pos - idx;
        return buf[idx] * (1 - fr) + buf[(idx + 1) % eLen] * fr;
      };

      const ensL = (readTap(this.ensBufL, d1) + readTap(this.ensBufR, d2) + readTap(this.ensBufL, d3)) * 0.34;
      const ensR = (readTap(this.ensBufR, d1) + readTap(this.ensBufL, d3) + readTap(this.ensBufR, d2)) * 0.34;
      this.ensWrite = (this.ensWrite + 1) % eLen;

      const spr = sm.spread * 0.62;
      const cL = mixL * (1 - spr * 0.35) + ensL * spr;
      const cR = mixR * (1 - spr * 0.35) + ensR * spr;

      // Cathedral 4-ch FDN Space
      const fb = 0.64 + sm.space * 0.25;
      const r0 = this.fdnBufs[0][this.fdnIdx[0]];
      const r1 = this.fdnBufs[1][this.fdnIdx[1]];
      const r2 = this.fdnBufs[2][this.fdnIdx[2]];
      const r3 = this.fdnBufs[3][this.fdnIdx[3]];
      this.fdnLp[0] += (r0 - this.fdnLp[0]) * 0.35;
      this.fdnLp[1] += (r1 - this.fdnLp[1]) * 0.35;
      this.fdnLp[2] += (r2 - this.fdnLp[2]) * 0.35;
      this.fdnLp[3] += (r3 - this.fdnLp[3]) * 0.35;
      const d0 = this.fdnLp[0], d1r = this.fdnLp[1], d2r = this.fdnLp[2], d3r = this.fdnLp[3];
      const inM = (cL + cR) * 0.5;
      this.fdnBufs[0][this.fdnIdx[0]] = 0.5 * (d0 + d1r + d2r + d3r) * fb + cL * 0.5;
      this.fdnBufs[1][this.fdnIdx[1]] = 0.5 * (d0 - d1r + d2r - d3r) * fb + cR * 0.5;
      this.fdnBufs[2][this.fdnIdx[2]] = 0.5 * (d0 + d1r - d2r - d3r) * fb + inM * 0.5;
      this.fdnBufs[3][this.fdnIdx[3]] = 0.5 * (d0 - d1r - d2r + d3r) * fb - inM * 0.45;
      for (let c = 0; c < 4; c++) this.fdnIdx[c] = (this.fdnIdx[c] + 1) % this.fdnBufs[c].length;

      const wetMix = sm.space * 0.58;
      let sL = Math.tanh((cL * (1 - sm.space * 0.22) + (d0 + d2r) * 0.55 * wetMix) * 1.15) * this.gateEnv;
      let sR = Math.tanh((cR * (1 - sm.space * 0.22) + (d1r + d3r) * 0.55 * wetMix) * 1.15) * this.gateEnv;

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
  registerProcessor('nbt-chorale', NbtChoraleProcessor);
}
