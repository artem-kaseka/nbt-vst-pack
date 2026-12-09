// NBT VST PACK — ROSIN: Bowed & Modal Resonator Synthesizer (AudioWorkletProcessor)
// 6 voices, continuous Helmholtz bow-friction exciter + strike mallet impulse
// into an 8-mode unconditionally stable coupled-form resonant modal bank
// (Cello, Singing Glass, Metal Bar, Bronze Bell), stereo modal spread + warm hall space.

class NbtRosinProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.sr = typeof sampleRate === 'number' ? sampleRate : 48000;
    this.invSr = 1 / this.sr;
    this.frameCounter = 0;
    this.blockCount = 0;
    this.offlineMode = false;
    this.voiceAge = 0;
    this.rngState = 0x3b8c29e5;

    this.params = {
      body: 0,
      bowPressure: 0.58,
      bowSpeed: 0.62,
      strike: 0.18,
      brightness: 0.58,
      decay: 1.8,
      inharmonicity: 0.14,
      vibrato: 0.28,
      attack: 0.16,
      space: 0.42,
    };
    this.smooth = {
      bowPressure: 0.58,
      bowSpeed: 0.62,
      brightness: 0.58,
      space: 0.42,
    };

    this.pitchBend = 0;
    this.modWheel = 0;
    this.gateTarget = 1;
    this.gateEnv = 1;
    this.queue = [];
    this.queueIdx = 0;

    // 4 physical material modal ratio tables (8 modes each)
    this.bodyTables = [
      // 0: Bowed Cello / String (rich harmonic series with subtle stiffness)
      { ratios: [1.0, 2.0, 3.002, 4.005, 5.01, 6.018, 7.028, 8.04], amps: [1.0, 0.72, 0.52, 0.36, 0.25, 0.18, 0.12, 0.08] },
      // 1: Singing Glass Armonica
      { ratios: [1.0, 2.32, 3.98, 5.84, 7.95, 10.2, 12.6, 15.1], amps: [1.0, 0.58, 0.36, 0.22, 0.15, 0.1, 0.07, 0.05] },
      // 2: Metal Vibraphone / Marimba Bar
      { ratios: [1.0, 2.756, 5.404, 8.933, 4.0, 6.2, 10.5, 13.2], amps: [1.0, 0.48, 0.28, 0.16, 0.22, 0.12, 0.08, 0.05] },
      // 3: Bronze Cathedral Bell
      { ratios: [0.5, 1.0, 1.183, 1.506, 2.0, 2.514, 2.662, 3.011], amps: [0.52, 1.0, 0.68, 0.54, 0.46, 0.32, 0.24, 0.2] },
    ];

    // 6 polyphonic voices, each with 8 coupled-form 2-pole modal resonators
    this.voices = [];
    for (let i = 0; i < 6; i++) {
      this.voices.push({
        active: false,
        note: -1,
        vel: 0,
        age: 0,
        freq: 220,
        bowEnv: 0,
        stage: 0, // 0=off, 1=atk, 2=sus, 3=rel
        strikeEnv: 0,
        vibPhase: i * 0.17,
        bowPhase: 0,
        noiseLp: 0,
        // 8 modal states (re, im) for coupled-form resonators
        mRe: new Float64Array(8),
        mIm: new Float64Array(8),
        energy: 0,
        pan: 0,
      });
    }

    // 4-ch Hadamard FDN concert hall reverb
    const baseLens = [0.0313, 0.0389, 0.0467, 0.0541];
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
        this.rngState = 0x3b8c29e5;
        for (const v of this.voices) {
          v.active = false; v.bowEnv = 0; v.stage = 0; v.strikeEnv = 0; v.energy = 0;
          v.mRe.fill(0); v.mIm.fill(0);
        }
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
        const score = (v.stage === 3 ? 0 : 100) + v.energy * 100 + v.age * 0.0001;
        if (score < best) { best = score; chosen = v; }
      }
    }

    chosen.active = true;
    chosen.note = note;
    chosen.vel = Math.max(0.1, Math.min(1, vel));
    chosen.age = ++this.voiceAge;
    chosen.freq = 440 * Math.pow(2, (note - 69) / 12);
    chosen.stage = 1;
    chosen.strikeEnv = 1.0;
    chosen.energy = 1.0;
    chosen.pan = Math.max(-0.5, Math.min(0.5, (note - 60) * 0.02));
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

    const bodyIdx = Math.max(0, Math.min(3, Math.round(p.body)));
    const table = this.bodyTables[bodyIdx];

    const atkInc = 1 / Math.max(8, p.attack * sr);
    const bowRelCoeff = Math.exp(-5.0 / Math.max(64, sr * 0.35));
    const strikeCoeff = Math.exp(-1 / (0.0035 * sr));
    const bendMult = Math.pow(2, (this.pitchBend * 2) / 12);
    const gateCoeff = 1 - Math.exp(-1 / (sr * 0.004));
    const vibInc = 5.4 * invSr;
    const inharm = p.inharmonicity;

    for (let i = 0; i < len; i++) {
      const curFrame = this.frameCounter + i;
      while (this.queueIdx < this.queue.length && this.queue[this.queueIdx].frame <= curFrame) {
        this._dispatchEvent(this.queue[this.queueIdx++]);
      }

      sm.bowPressure += (p.bowPressure - sm.bowPressure) * 0.004;
      sm.bowSpeed += (p.bowSpeed - sm.bowSpeed) * 0.004;
      sm.brightness += (p.brightness - sm.brightness) * 0.004;
      sm.space += (p.space - sm.space) * 0.004;
      this.gateEnv += (this.gateTarget - this.gateEnv) * gateCoeff;

      const pressure = Math.min(1, sm.bowPressure + this.modWheel * 0.35);
      const speed = sm.bowSpeed;
      const bright = sm.brightness;

      let mixL = 0;
      let mixR = 0;

      for (let vi = 0; vi < 6; vi++) {
        const v = this.voices[vi];
        if (!v.active) continue;

        if (v.stage === 1) {
          v.bowEnv += atkInc;
          if (v.bowEnv >= 1) { v.bowEnv = 1; v.stage = 2; }
        } else if (v.stage === 3) {
          v.bowEnv *= bowRelCoeff;
        }

        v.vibPhase += vibInc;
        if (v.vibPhase >= 1) v.vibPhase -= 1;
        const vibSemis = Math.sin(v.vibPhase * TWO_PI) * p.vibrato * 0.32 * v.bowEnv;
        const f0 = v.freq * bendMult * Math.pow(2, vibSemis / 12);

        // 1. Continuous Helmholtz Bow-Friction Exciter
        // Combines nonlinear friction drive + rosin micro-grit + pitched stick-slip pulse
        v.bowPhase += f0 * invSr;
        if (v.bowPhase >= 1) v.bowPhase -= 1;

        const wn = this._rand();
        v.noiseLp += (wn - v.noiseLp) * (0.14 + bright * 0.45);

        // Feedback from fundamental mode velocity creates authentic self-sustained bow lock
        const modalVel = v.mIm[0] * 1.4;
        const bowTargetVel = (0.22 + speed * 0.78) * v.bowEnv;
        const dv = bowTargetVel - modalVel;
        // Nonlinear stick-slip friction curve: F(dv) = dv * exp(-alpha * dv^2)
        const alpha = 1.6 + pressure * 3.8;
        const friction = dv * Math.exp(-alpha * dv * dv) * (0.4 + pressure * 1.6);

        // Subtle Helmholtz sawtooth slip pulse + rosin noise
        const slipPulse = (2 * v.bowPhase - 1) * (0.18 + 0.28 * pressure) * speed * v.bowEnv;
        const bowExc = (friction * 0.28 + slipPulse * 0.22 + v.noiseLp * (0.06 + 0.1 * pressure) * speed * v.bowEnv) * (0.45 + 0.55 * v.vel);

        // 2. Mallet / Strike impulse exciter (short smooth burst for crisp bell/bar attack)
        let strikeExc = 0;
        if (v.strikeEnv > 0.001) {
          strikeExc = (0.72 + 0.28 * v.noiseLp) * v.strikeEnv * p.strike * (0.45 + 0.55 * v.vel);
          v.strikeEnv *= strikeCoeff;
        }

        // 3. Feed exciters into 8 coupled-form resonant modes (unconditionally stable!)
        // Bow excitation scales with sqrt(1-r) for steady-state gain consistency;
        // Strike excitation drives modes directly (impulse gain independent of decay time!).
        let vOutL = 0;
        let vOutR = 0;
        const nyqLimit = sr * 0.43;

        for (let m = 0; m < 8; m++) {
          const baseRatio = table.ratios[m];
          const stretch = 1 + inharm * 0.028 * m * m;
          const fm = f0 * baseRatio * stretch;
          if (fm >= nyqLimit) continue;

          const modeDecay = p.decay / (1 + m * (0.62 - bright * 0.36));
          const r = Math.exp(-3.8 / Math.max(16, modeDecay * sr));
          const w = TWO_PI * fm * invSr;
          const rc = r * Math.cos(w);
          const rs = r * Math.sin(w);

          const bowDrive = bowExc * Math.sqrt(Math.max(1e-6, 1 - r)) * 6.8;
          const strikeDrive = strikeExc * 0.11;
          const modeIn = bowDrive + strikeDrive;

          const re = v.mRe[m];
          const im = v.mIm[m];
          // Soft-saturate state gently so sustained bowing stays rich & never blows up
          const nRe = Math.tanh((rc * re - rs * im + modeIn) * 0.65) * 1.538;
          const nIm = Math.tanh((rs * re + rc * im) * 0.65) * 1.538;
          v.mRe[m] = nRe;
          v.mIm[m] = nIm;

          const tilt = Math.pow(0.48 + bright * 0.68, m * 0.52);
          const mAmp = table.amps[m] * tilt;
          const sig = nRe * mAmp;

          if ((m & 1) === 0) {
            vOutL += sig * 1.08;
            vOutR += sig * 0.92;
          } else {
            vOutL += sig * 0.92;
            vOutR += sig * 1.08;
          }
        }

        const absE = Math.abs(vOutL) + Math.abs(vOutR);
        v.energy = v.energy * 0.999 + absE * 0.001;
        if (v.stage === 3 && v.bowEnv < 0.001 && v.energy < 0.00025) {
          v.active = false;
          v.stage = 0;
          continue;
        }

        const pL = 1 - Math.max(0, v.pan);
        const pR = 1 + Math.min(0, v.pan);
        mixL += vOutL * pL * 0.88;
        mixR += vOutR * pR * 0.88;
      }

      // 4-ch FDN Concert Hall Space
      const fb = 0.58 + sm.space * 0.28;
      const r0 = this.fdnBufs[0][this.fdnIdx[0]];
      const r1 = this.fdnBufs[1][this.fdnIdx[1]];
      const r2 = this.fdnBufs[2][this.fdnIdx[2]];
      const r3 = this.fdnBufs[3][this.fdnIdx[3]];
      this.fdnLp[0] += (r0 - this.fdnLp[0]) * 0.4;
      this.fdnLp[1] += (r1 - this.fdnLp[1]) * 0.4;
      this.fdnLp[2] += (r2 - this.fdnLp[2]) * 0.4;
      this.fdnLp[3] += (r3 - this.fdnLp[3]) * 0.4;
      const d0 = this.fdnLp[0], d1 = this.fdnLp[1], d2 = this.fdnLp[2], d3 = this.fdnLp[3];
      const inM = (mixL + mixR) * 0.5;
      this.fdnBufs[0][this.fdnIdx[0]] = 0.5 * (d0 + d1 + d2 + d3) * fb + mixL * 0.5;
      this.fdnBufs[1][this.fdnIdx[1]] = 0.5 * (d0 - d1 + d2 - d3) * fb + mixR * 0.5;
      this.fdnBufs[2][this.fdnIdx[2]] = 0.5 * (d0 + d1 - d2 - d3) * fb + inM * 0.5;
      this.fdnBufs[3][this.fdnIdx[3]] = 0.5 * (d0 - d1 - d2 + d3) * fb - inM * 0.45;
      for (let c = 0; c < 4; c++) this.fdnIdx[c] = (this.fdnIdx[c] + 1) % this.fdnBufs[c].length;

      const wetMix = sm.space * 0.54;
      let sL = Math.tanh((mixL * (1 - sm.space * 0.2) + (d0 + d2) * 0.55 * wetMix) * 1.15) * this.gateEnv;
      let sR = Math.tanh((mixR * (1 - sm.space * 0.2) + (d1 + d3) * 0.55 * wetMix) * 1.15) * this.gateEnv;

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
  registerProcessor('nbt-rosin', NbtRosinProcessor);
}
