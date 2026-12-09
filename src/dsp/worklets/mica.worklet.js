// NBT VST PACK — MICA: Granular Synthesizer over Synthesized Internal Buffers (AudioWorkletProcessor)
// Zero audio samples: 4 pitch-anchored (C4 = 261.63 Hz) source buffers mathematically synthesized at init.
// 6 polyphonic voices spawning up to 48 overlapping Hann-windowed stereo grains (density, size, spray,
// pitch, freeze, reverse), tone lowpass, and lush stereo FDN reverb.

class NbtMicaProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.sr = typeof sampleRate === 'number' ? sampleRate : 48000;
    this.invSr = 1 / this.sr;
    this.frameCounter = 0;
    this.blockCount = 0;
    this.offlineMode = false;
    this.voiceAge = 0;
    this.rngState = 0x51a7c3d1;

    this.params = {
      source: 0,
      position: 0.32,
      freeze: 0,
      density: 18,
      size: 0.13,
      spray: 0.36,
      pitch: 0,
      reverse: 0.22,
      filter: 7800,
      space: 0.52,
    };
    this.smooth = {
      position: 0.32,
      filter: 7800,
      space: 0.52,
    };

    this.pitchBend = 0;
    this.modWheel = 0;
    this.gateTarget = 1;
    this.gateEnv = 1;
    this.queue = [];
    this.queueIdx = 0;

    // Synthesize 4 internal 2.0-second source buffers anchored at C4 (261.6256 Hz)
    this.bufLen = Math.round(this.sr * 2.0);
    this.sources = this._synthesizeSources();

    // Scan head drift phase when unfrozen
    this.scanDrift = 0;

    // 6 note voices (manage note envelopes & grain spawn timers)
    this.voices = [];
    for (let i = 0; i < 6; i++) {
      this.voices.push({
        active: false,
        note: -1,
        vel: 0,
        age: 0,
        env: 0,
        stage: 0, // 0=off, 1=atk, 2=sus, 3=rel
        spawnAccum: 0,
      });
    }

    // Pool of 48 simultaneous stereo grains
    this.grains = [];
    for (let i = 0; i < 48; i++) {
      this.grains.push({
        active: false,
        voiceIdx: -1,
        sourceIdx: 0,
        readPos: 0,
        inc: 1,
        age: 0,
        length: 4096,
        gainL: 0.5,
        gainR: 0.5,
      });
    }

    // Stereo tone lowpass
    this.lpL = 0; this.lpR = 0;

    // 4-ch Hadamard FDN lush ambient reverb
    const baseLens = [0.0353, 0.0439, 0.0521, 0.0613];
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
    return (x >>> 0) / 4294967296;
  }

  _synthesizeSources() {
    const N = this.bufLen;
    const sr = this.sr;
    const f0 = 261.625565; // C4 pitch reference
    const TWO_PI = 6.28318530718;
    const srcs = [
      new Float32Array(N),
      new Float32Array(N),
      new Float32Array(N),
      new Float32Array(N),
    ];

    // Source 0: Glass Harmonics — evolving crystalline additive + shimmer overtones (C4 + 5th + octaves)
    {
      const buf = srcs[0];
      const ratios = [1, 2, 3, 4, 5, 6, 8, 1.5, 2.5];
      const amps = [0.55, 0.34, 0.24, 0.18, 0.14, 0.1, 0.08, 0.18, 0.09];
      for (let i = 0; i < N; i++) {
        const t = i / sr;
        const pos = i / N;
        let s = 0;
        for (let k = 0; k < ratios.length; k++) {
          const swell = 0.55 + 0.45 * Math.sin(TWO_PI * (0.5 + k * 0.27) * pos + k * 1.1);
          const fm = 0.22 * Math.sin(TWO_PI * f0 * ratios[k] * 2.0 * t) * Math.sin(TWO_PI * 0.5 * pos);
          s += amps[k] * swell * Math.sin(TWO_PI * f0 * ratios[k] * t + fm);
        }
        buf[i] = s * 0.55;
      }
    }

    // Source 1: Bowed Drone — rich warm harmonic series with slow formant sweep
    {
      const buf = srcs[1];
      for (let i = 0; i < N; i++) {
        const t = i / sr;
        const pos = i / N;
        const centerH = 2.5 + 4.5 * (0.5 - 0.5 * Math.cos(TWO_PI * pos));
        let s = 0;
        for (let h = 1; h <= 14; h++) {
          const det = 1 + 0.0018 * Math.sin(h * 2.3);
          const formant = 0.35 + 0.85 * Math.exp(-Math.pow((h - centerH) / 2.2, 2));
          s += (formant / Math.pow(h, 0.82)) * Math.sin(TWO_PI * f0 * h * det * t + h * 0.7);
        }
        buf[i] = s * 0.36;
      }
    }

    // Source 2: Pluck Cloud — synthesized harmonic plucked bursts at C4 / G4 / C5 / E5
    {
      const buf = srcs[2];
      const burstTimes = [0.02, 0.34, 0.68, 1.02, 1.38, 1.7];
      const mults = [1, 1.5, 2, 1.25, 2, 1.5];
      for (let b = 0; b < burstTimes.length; b++) {
        const startIdx = Math.round(burstTimes[b] * sr);
        const f = f0 * mults[b];
        const dur = Math.round(0.75 * sr);
        for (let k = 0; k < dur; k++) {
          const idx = (startIdx + k) % N;
          const tk = k / sr;
          const env = Math.exp(-tk * 4.5) * Math.min(1, k / (0.004 * sr));
          let w = 0;
          for (let h = 1; h <= 8; h++) {
            const hEnv = Math.exp(-tk * (2.5 + h * 2.1));
            w += (hEnv / h) * Math.sin(TWO_PI * f * h * tk);
          }
          buf[idx] += w * env * 0.5;
        }
      }
    }

    // Source 3: Metal Choir — ethereal shimmer with subtle inharmonic bell partials + airy sheen
    {
      const buf = srcs[3];
      const partials = [1, 2, 2.998, 4.006, 5.012, 6.02, 7.99];
      for (let i = 0; i < N; i++) {
        const t = i / sr;
        const pos = i / N;
        let s = 0;
        for (let k = 0; k < partials.length; k++) {
          const env = 0.5 + 0.5 * Math.sin(TWO_PI * (1 + k * 0.5) * pos + k);
          s += (env / Math.pow(k + 1, 0.75)) * Math.sin(TWO_PI * f0 * partials[k] * t + 0.3 * Math.sin(TWO_PI * 1.5 * pos));
        }
        buf[i] = s * 0.44;
      }
    }

    // Normalize all 4 buffers & crossfade loop boundaries seamlessly
    const fadeLen = Math.round(0.05 * sr);
    for (let s = 0; s < 4; s++) {
      const buf = srcs[s];
      for (let i = 0; i < fadeLen; i++) {
        const w = i / fadeLen;
        buf[i] = buf[i] * w + buf[N - fadeLen + i] * (1 - w);
      }
      let peak = 0;
      for (let i = 0; i < N; i++) {
        const a = Math.abs(buf[i]);
        if (a > peak) peak = a;
      }
      const norm = peak > 1e-5 ? 0.9 / peak : 1;
      for (let i = 0; i < N; i++) buf[i] *= norm;
    }

    return srcs;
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
        this.rngState = 0x51a7c3d1;
        this.scanDrift = 0;
        for (const v of this.voices) { v.active = false; v.env = 0; v.stage = 0; v.spawnAccum = 0; }
        for (const g of this.grains) g.active = false;
        for (const b of this.fdnBufs) b.fill(0);
        this.fdnLp.fill(0);
        this.lpL = this.lpR = 0;
        this.dcX1L = this.dcY1L = this.dcX1R = this.dcY1R = 0;
        break;
    }
  }

  _noteOn(note, vel) {
    let chosenIdx = -1;
    for (let i = 0; i < this.voices.length; i++) {
      if (this.voices[i].active && this.voices[i].note === note) { chosenIdx = i; break; }
    }
    if (chosenIdx < 0) {
      for (let i = 0; i < this.voices.length; i++) {
        if (!this.voices[i].active) { chosenIdx = i; break; }
      }
    }
    if (chosenIdx < 0) {
      let best = Infinity;
      for (let i = 0; i < this.voices.length; i++) {
        const v = this.voices[i];
        const score = (v.stage === 3 ? 0 : 100) + v.env * 50 + v.age * 0.0001;
        if (score < best) { best = score; chosenIdx = i; }
      }
    }

    const v = this.voices[chosenIdx];
    v.active = true;
    v.note = note;
    v.vel = Math.max(0.1, Math.min(1, vel));
    v.age = ++this.voiceAge;
    v.stage = 1;
    v.spawnAccum = 1.0; // spawn immediately on note onset
    this._spawnGrain(chosenIdx, v);
  }

  _noteOff(note) {
    for (const v of this.voices) {
      if (v.active && v.note === note && v.stage !== 3) {
        v.stage = 3;
      }
    }
  }

  _spawnGrain(voiceIdx, v) {
    // Find free grain slot (or steal oldest)
    let slot = null;
    let maxAge = -1;
    for (const g of this.grains) {
      if (!g.active) { slot = g; break; }
      if (g.age > maxAge) { maxAge = g.age; slot = g; }
    }
    if (!slot) return;

    const p = this.params;
    const spray = Math.min(1, p.spray + this.modWheel * 0.4);
    const srcIdx = Math.max(0, Math.min(3, Math.round(p.source)));
    const N = this.bufLen;

    const basePos = (this.smooth.position + (p.freeze >= 0.5 ? 0 : this.scanDrift)) % 1;
    const jitter = (this._rand() * 2 - 1) * spray * 0.24;
    let startPos = (basePos + jitter + 2) % 1;

    const rev = this._rand() < p.reverse;
    const microDetune = (this._rand() * 2 - 1) * spray * 0.18; // subtle lush chorus scatter in semitones
    const semi = (v.note - 60) + p.pitch + this.pitchBend * 2 + microDetune;
    const rate = Math.pow(2, semi / 12);

    const sizeJitter = 1 + (this._rand() * 2 - 1) * spray * 0.22;
    const lenSamples = Math.max(512, Math.round(p.size * sizeJitter * this.sr));

    const pan = (this._rand() * 2 - 1) * (0.25 + spray * 0.7);
    const ang = (pan + 1) * 0.7853981634; // 0..pi/2

    slot.active = true;
    slot.voiceIdx = voiceIdx;
    slot.sourceIdx = srcIdx;
    slot.readPos = startPos * N;
    slot.inc = rev ? -rate : rate;
    slot.age = 0;
    slot.length = lenSamples;
    // Overlap-compensated grain amplitude so dense clouds and sparse micro-droplets sit at equal loudness
    const overlap = Math.max(0.45, p.density * p.size);
    const overlapComp = 1 / Math.sqrt(overlap);
    const amp = 1.08 * overlapComp * (0.45 + 0.55 * v.vel);
    slot.gainL = Math.cos(ang) * amp;
    slot.gainR = Math.sin(ang) * amp;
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
    const N = this.bufLen;
    const TWO_PI = 6.28318530718;

    const atkInc = 1 / Math.max(32, sr * 0.085);
    const relCoeff = Math.exp(-4.0 / Math.max(64, sr * 0.95));
    const gateCoeff = 1 - Math.exp(-1 / (sr * 0.004));
    const driftInc = 0.075 * invSr; // gentle scan movement when unfrozen

    for (let i = 0; i < len; i++) {
      const curFrame = this.frameCounter + i;
      while (this.queueIdx < this.queue.length && this.queue[this.queueIdx].frame <= curFrame) {
        this._dispatchEvent(this.queue[this.queueIdx++]);
      }

      sm.position += (p.position - sm.position) * 0.003;
      sm.filter += (p.filter - sm.filter) * 0.005;
      sm.space += (p.space - sm.space) * 0.004;
      this.gateEnv += (this.gateTarget - this.gateEnv) * gateCoeff;

      if (p.freeze < 0.5) {
        this.scanDrift += driftInc;
        if (this.scanDrift >= 1) this.scanDrift -= 1;
      }

      // Count active voices for density balancing
      let activeV = 0;
      for (let vi = 0; vi < 6; vi++) if (this.voices[vi].active) activeV++;
      const perVoiceRate = (p.density / Math.max(1, Math.pow(activeV, 0.55))) * invSr;

      for (let vi = 0; vi < 6; vi++) {
        const v = this.voices[vi];
        if (!v.active) continue;

        if (v.stage === 1) {
          v.env += atkInc;
          if (v.env >= 1) { v.env = 1; v.stage = 2; }
        } else if (v.stage === 3) {
          v.env *= relCoeff;
          if (v.env < 0.0004) {
            v.active = false;
            v.env = 0;
            v.stage = 0;
            continue;
          }
        }

        v.spawnAccum += perVoiceRate;
        if (v.spawnAccum >= 1) {
          v.spawnAccum -= 1;
          this._spawnGrain(vi, v);
        }
      }

      // Accumulate active grains with smooth Hann window
      let mixL = 0;
      let mixR = 0;
      for (let gi = 0; gi < 48; gi++) {
        const g = this.grains[gi];
        if (!g.active) continue;

        const prog = g.age / g.length;
        if (prog >= 1) {
          g.active = false;
          continue;
        }
        const win = 0.5 - 0.5 * Math.cos(TWO_PI * prog);
        const buf = this.sources[g.sourceIdx];

        let rp = g.readPos;
        if (rp < 0) rp += N;
        else if (rp >= N) rp -= N;
        const i0 = rp | 0;
        const i1 = i0 + 1 < N ? i0 + 1 : 0;
        const frac = rp - i0;
        const sample = buf[i0] + (buf[i1] - buf[i0]) * frac;

        const vEnv = g.voiceIdx >= 0 ? this.voices[g.voiceIdx].env : 1;
        const w = sample * win * (0.2 + 0.8 * vEnv);
        mixL += w * g.gainL;
        mixR += w * g.gainR;

        g.readPos = rp + g.inc;
        g.age++;
      }

      // Warm tone filter
      const lpA = Math.min(0.95, 1 - Math.exp(-TWO_PI * sm.filter * invSr));
      this.lpL += (mixL - this.lpL) * lpA;
      this.lpR += (mixR - this.lpR) * lpA;
      const tL = this.lpL;
      const tR = this.lpR;

      // Lush 4-ch FDN Ambient Reverb
      const fb = 0.62 + sm.space * 0.27;
      const r0 = this.fdnBufs[0][this.fdnIdx[0]];
      const r1 = this.fdnBufs[1][this.fdnIdx[1]];
      const r2 = this.fdnBufs[2][this.fdnIdx[2]];
      const r3 = this.fdnBufs[3][this.fdnIdx[3]];
      this.fdnLp[0] += (r0 - this.fdnLp[0]) * 0.36;
      this.fdnLp[1] += (r1 - this.fdnLp[1]) * 0.36;
      this.fdnLp[2] += (r2 - this.fdnLp[2]) * 0.36;
      this.fdnLp[3] += (r3 - this.fdnLp[3]) * 0.36;
      const d0 = this.fdnLp[0], d1 = this.fdnLp[1], d2 = this.fdnLp[2], d3 = this.fdnLp[3];
      const inM = (tL + tR) * 0.5;
      this.fdnBufs[0][this.fdnIdx[0]] = 0.5 * (d0 + d1 + d2 + d3) * fb + tL * 0.5;
      this.fdnBufs[1][this.fdnIdx[1]] = 0.5 * (d0 - d1 + d2 - d3) * fb + tR * 0.5;
      this.fdnBufs[2][this.fdnIdx[2]] = 0.5 * (d0 + d1 - d2 - d3) * fb + inM * 0.5;
      this.fdnBufs[3][this.fdnIdx[3]] = 0.5 * (d0 - d1 - d2 + d3) * fb - inM * 0.45;
      for (let c = 0; c < 4; c++) this.fdnIdx[c] = (this.fdnIdx[c] + 1) % this.fdnBufs[c].length;

      const wetMix = sm.space * 0.62;
      let sL = Math.tanh((tL * (1 - sm.space * 0.22) + (d0 + d2) * 0.55 * wetMix) * 1.18) * this.gateEnv;
      let sR = Math.tanh((tR * (1 - sm.space * 0.22) + (d1 + d3) * 0.55 * wetMix) * 1.18) * this.gateEnv;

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
  registerProcessor('nbt-mica', NbtMicaProcessor);
}
