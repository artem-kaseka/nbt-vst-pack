// NBT VST PACK — KILN: 4-Operator FM Synthesizer (AudioWorkletProcessor)
// 8 voices, 6 classic FM algorithms, 2-sample anti-hunting Op4 feedback,
// velocity-sensitive modulator envelopes, stereo ensemble chorus + FDN space.

class NbtKilnProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.sr = typeof sampleRate === 'number' ? sampleRate : 48000;
    this.invSr = 1 / this.sr;
    this.frameCounter = 0;
    this.blockCount = 0;
    this.offlineMode = false;
    this.voiceAge = 0;

    this.params = {
      algorithm: 0,
      ratio: 2.0,
      modIndex: 0.48,
      feedback: 0.22,
      modDecay: 0.65,
      brightness: 0.62,
      attack: 0.004,
      release: 0.72,
      chorus: 0.36,
      space: 0.32,
    };
    this.smooth = {
      ratio: 2.0,
      modIndex: 0.48,
      feedback: 0.22,
      brightness: 0.62,
      chorus: 0.36,
      space: 0.32,
    };

    this.pitchBend = 0;
    this.modWheel = 0;
    this.gateTarget = 1;
    this.gateEnv = 1;

    this.queue = [];
    this.queueIdx = 0;

    this.voices = [];
    for (let i = 0; i < 8; i++) {
      this.voices.push({
        active: false,
        note: -1,
        vel: 0,
        age: 0,
        freq: 220,
        p1: 0, p2: 0, p3: 0, p4: 0,
        fb1: 0, fb2: 0,
        carEnv: 0,
        carStage: 0, // 0=off, 1=atk, 2=sustain/decay, 3=rel
        modEnv: 0,
        modEnvFast: 0,
        pan: 0,
      });
    }

    // Stereo BBD-style chorus buffer
    this.chorusLen = Math.max(512, Math.round(this.sr * 0.035));
    this.chorusBufL = new Float32Array(this.chorusLen);
    this.chorusBufR = new Float32Array(this.chorusLen);
    this.chorusWrite = 0;
    this.chorusPhase = 0;

    // Tone filter state
    this.toneLpL = 0; this.toneLpR = 0;

    // 4-channel Hadamard FDN stereo reverb
    const baseLens = [0.0273, 0.0349, 0.0419, 0.0461];
    this.fdnBufs = baseLens.map((sec) => new Float32Array(Math.max(64, Math.round(sec * this.sr))));
    this.fdnIdx = [0, 0, 0, 0];
    this.fdnLp = [0, 0, 0, 0];

    this.dcX1L = 0; this.dcY1L = 0;
    this.dcX1R = 0; this.dcY1R = 0;
    this.lastReportedVoices = -1;

    this.port.onmessage = (e) => this._onMessage(e.data);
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
          if (v.active) v.carStage = 3;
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
        for (const v of this.voices) {
          v.active = false; v.carEnv = 0; v.carStage = 0; v.fb1 = v.fb2 = 0;
        }
        this.chorusBufL.fill(0); this.chorusBufR.fill(0);
        for (const b of this.fdnBufs) b.fill(0);
        this.fdnLp.fill(0);
        this.toneLpL = this.toneLpR = 0;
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
        const score = (v.carStage === 3 ? 0 : 100) + v.carEnv * 50 + v.age * 0.0001;
        if (score < bestScore) { bestScore = score; chosen = v; }
      }
    }

    chosen.active = true;
    chosen.note = note;
    chosen.vel = Math.max(0.05, Math.min(1, vel));
    chosen.age = ++this.voiceAge;
    chosen.freq = 440 * Math.pow(2, (note - 69) / 12);
    chosen.p1 = 0; chosen.p2 = 0; chosen.p3 = 0; chosen.p4 = 0;
    chosen.fb1 = 0; chosen.fb2 = 0;
    chosen.carStage = 1;
    chosen.modEnv = 1.0;
    chosen.modEnvFast = 1.0;
    chosen.pan = Math.max(-0.45, Math.min(0.45, (note - 60) * 0.016));
  }

  _noteOff(note) {
    for (const v of this.voices) {
      if (v.active && v.note === note && v.carStage !== 3) {
        v.carStage = 3;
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

    const algo = Math.max(0, Math.min(5, Math.round(p.algorithm)));
    const atkInc = 1 / Math.max(2, p.attack * sr);
    const carDec = Math.exp(-1 / Math.max(32, sr * 2.8)); // natural gentle piano-like sustain decay
    const carRel = Math.exp(-4.2 / Math.max(16, p.release * sr));
    const modDec = Math.exp(-3.6 / Math.max(16, p.modDecay * sr));
    const modFastDec = Math.exp(-6.0 / Math.max(16, (p.modDecay * 0.22) * sr));
    const bendMult = Math.pow(2, (this.pitchBend * 2) / 12);
    const gateCoeff = 1 - Math.exp(-1 / (sr * 0.004));

    const cLen = this.chorusLen;
    const chorusLfoInc = 0.72 * invSr;

    for (let i = 0; i < len; i++) {
      const curFrame = this.frameCounter + i;
      while (this.queueIdx < this.queue.length && this.queue[this.queueIdx].frame <= curFrame) {
        this._dispatchEvent(this.queue[this.queueIdx++]);
      }

      sm.ratio += (p.ratio - sm.ratio) * 0.004;
      sm.modIndex += (p.modIndex - sm.modIndex) * 0.005;
      sm.feedback += (p.feedback - sm.feedback) * 0.004;
      sm.brightness += (p.brightness - sm.brightness) * 0.004;
      sm.chorus += (p.chorus - sm.chorus) * 0.004;
      sm.space += (p.space - sm.space) * 0.004;
      this.gateEnv += (this.gateTarget - this.gateEnv) * gateCoeff;

      const idxTotal = Math.min(1.25, sm.modIndex + this.modWheel * 0.4);
      const fbAmt = sm.feedback * 1.45;
      const rMain = sm.ratio;

      let mixL = 0;
      let mixR = 0;

      for (let vi = 0; vi < 8; vi++) {
        const v = this.voices[vi];
        if (!v.active) continue;

        if (v.carStage === 1) {
          v.carEnv += atkInc;
          if (v.carEnv >= 1) { v.carEnv = 1; v.carStage = 2; }
        } else if (v.carStage === 2) {
          // Gentle natural decay on keys/bells (brass algorithm 2 holds fuller)
          if (algo !== 2 && algo !== 3) {
            v.carEnv *= carDec;
          }
        } else if (v.carStage === 3) {
          v.carEnv *= carRel;
          if (v.carEnv < 0.0003) {
            v.active = false;
            v.carEnv = 0;
            v.carStage = 0;
            continue;
          }
        }

        v.modEnv *= modDec;
        v.modEnvFast *= modFastDec;

        const f0 = v.freq * bendMult;
        // Scale down high-frequency FM index gently to avoid Nyquist aliasing
        const nyqGuard = Math.max(0.25, 1 - (f0 / 6000) * 0.55);
        const velMod = (0.4 + 0.85 * v.vel) * nyqGuard;

        // Operator frequency ratios per algorithm
        let r1 = 1, r2 = rMain, r3 = 1, r4 = rMain;
        if (algo === 0) { // Dual Tine E-Piano: [2->1] + [4->3] (warm body + glassy tine)
          r1 = 1.0; r2 = 1.0; r3 = 1.0; r4 = rMain * 7.0 * 0.5; // default ratio=2 -> r4=7 (classic DX7 Rhodes 1:14/1:7 tine!)
        } else if (algo === 1) { // Bell Fan: 4->(3,2,1) inharmonic
          r1 = 1.0; r2 = 2.0; r3 = rMain; r4 = rMain * 1.4142;
        } else if (algo === 2) { // Brass Chain: 4->3->2->1
          r1 = 1.0; r2 = 1.0; r3 = rMain; r4 = rMain;
        } else if (algo === 3) { // Organ Additive Stack
          r1 = 0.5; r2 = 1.0; r3 = 2.0; r4 = rMain * 1.5;
        } else if (algo === 4) { // Wood Marimba: [4->3] + [2->1]
          r1 = 1.0; r2 = rMain; r3 = 1.0; r4 = rMain * 2.5;
        } else { // Glass Cross: (4->3 + 2)->1
          r1 = 1.0; r2 = rMain * 0.5; r3 = rMain * 1.5; r4 = rMain * 2.756;
        }

        const dt = TWO_PI * f0 * invSr;
        v.p1 = (v.p1 + dt * r1) % TWO_PI;
        v.p2 = (v.p2 + dt * r2) % TWO_PI;
        v.p3 = (v.p3 + dt * r3) % TWO_PI;
        v.p4 = (v.p4 + dt * r4) % TWO_PI;

        // Op4 with 2-sample averaged self-feedback
        const fbAvg = 0.5 * (v.fb1 + v.fb2);
        const op4 = Math.sin(v.p4 + fbAvg * fbAmt);
        v.fb2 = v.fb1;
        v.fb1 = op4;

        let sample = 0;
        const m1 = idxTotal * 3.4 * velMod * (0.15 + 0.85 * v.modEnv);
        const mFast = idxTotal * 4.2 * velMod * v.modEnvFast;

        if (algo === 0) {
          // Dual Tine E-Piano: warm body (op2->op1) + sparkling tine (op4->op3)
          const op2 = Math.sin(v.p2);
          const body = Math.sin(v.p1 + op2 * m1 * 0.65);
          const tine = Math.sin(v.p3 * 1.0018 + op4 * mFast * 0.85) * (0.28 + 0.55 * v.modEnvFast);
          sample = body * 0.72 + tine * 0.45;
        } else if (algo === 1) {
          // Bell Fan
          const o3 = Math.sin(v.p3 + op4 * m1 * 0.9);
          const o2 = Math.sin(v.p2 + op4 * mFast * 0.8) * 0.45;
          const o1 = Math.sin(v.p1 + o3 * m1 * 0.75);
          sample = (o1 * 0.65 + o2 * 0.35 + o3 * 0.25 * v.modEnv) * 0.82;
        } else if (algo === 2) {
          // Full Chain Brass
          const o3 = Math.sin(v.p3 + op4 * m1 * 0.75);
          const o2 = Math.sin(v.p2 + o3 * m1 * 0.9);
          sample = Math.sin(v.p1 + o2 * (0.4 + m1 * 0.85));
        } else if (algo === 3) {
          // Organ Stack
          const o1 = Math.sin(v.p1);
          const o2 = Math.sin(v.p2 + op4 * m1 * 0.25);
          const o3 = Math.sin(v.p3);
          sample = (o1 * 0.4 + o2 * 0.4 + o3 * 0.25 + op4 * 0.2 * idxTotal) * 0.85;
        } else if (algo === 4) {
          // Marimba / Mallet
          const o2 = Math.sin(v.p2) * mFast;
          const o1 = Math.sin(v.p1 + o2 * 0.85);
          const o3 = Math.sin(v.p3 + op4 * mFast * 1.1) * v.modEnvFast;
          sample = o1 * 0.72 + o3 * 0.38;
        } else {
          // Glass Cross
          const o3 = Math.sin(v.p3 + op4 * m1 * 0.8);
          const o2 = Math.sin(v.p2) * mFast * 0.65;
          sample = Math.sin(v.p1 + (o3 * m1 * 0.6 + o2)) * 0.82 + o3 * 0.2 * v.modEnv;
        }

        const gain = v.carEnv * (0.35 + 0.65 * v.vel) * 0.38;
        const pL = 1 - Math.max(0, v.pan);
        const pR = 1 + Math.min(0, v.pan);
        mixL += sample * gain * pL;
        mixR += sample * gain * pR;
      }

      // Brightness tilt one-pole lowpass
      const lpCut = 900 + sm.brightness * sm.brightness * 15000;
      const lpA = Math.min(0.95, 1 - Math.exp(-TWO_PI * lpCut * invSr));
      this.toneLpL += (mixL - this.toneLpL) * lpA;
      this.toneLpR += (mixR - this.toneLpR) * lpA;
      let tL = this.toneLpL;
      let tR = this.toneLpR;

      // Stereo Chorus
      this.chorusPhase += chorusLfoInc;
      if (this.chorusPhase >= 1) this.chorusPhase -= 1;
      const cSinL = Math.sin(this.chorusPhase * TWO_PI);
      const cSinR = Math.cos(this.chorusPhase * TWO_PI);
      this.chorusBufL[this.chorusWrite] = tL;
      this.chorusBufR[this.chorusWrite] = tR;

      const dL = (0.009 + 0.0038 * cSinL) * sr;
      const dR = (0.011 + 0.0038 * cSinR) * sr;
      const rIdxL = (this.chorusWrite - dL + cLen * 2) % cLen;
      const rIdxR = (this.chorusWrite - dR + cLen * 2) % cLen;
      const iL0 = rIdxL | 0; const fL = rIdxL - iL0;
      const iR0 = rIdxR | 0; const fR = rIdxR - iR0;
      const chL = this.chorusBufL[iL0] * (1 - fL) + this.chorusBufL[(iL0 + 1) % cLen] * fL;
      const chR = this.chorusBufR[iR0] * (1 - fR) + this.chorusBufR[(iR0 + 1) % cLen] * fR;
      this.chorusWrite = (this.chorusWrite + 1) % cLen;

      const cAmt = sm.chorus * 0.48;
      tL = tL * (1 - cAmt * 0.3) + chL * cAmt;
      tR = tR * (1 - cAmt * 0.3) + chR * cAmt;

      // 4-ch FDN Space
      const fb = 0.56 + sm.space * 0.28;
      const r0 = this.fdnBufs[0][this.fdnIdx[0]];
      const r1 = this.fdnBufs[1][this.fdnIdx[1]];
      const r2 = this.fdnBufs[2][this.fdnIdx[2]];
      const r3 = this.fdnBufs[3][this.fdnIdx[3]];
      this.fdnLp[0] += (r0 - this.fdnLp[0]) * 0.45;
      this.fdnLp[1] += (r1 - this.fdnLp[1]) * 0.45;
      this.fdnLp[2] += (r2 - this.fdnLp[2]) * 0.45;
      this.fdnLp[3] += (r3 - this.fdnLp[3]) * 0.45;
      const d0 = this.fdnLp[0], d1 = this.fdnLp[1], d2 = this.fdnLp[2], d3 = this.fdnLp[3];
      const inM = (tL + tR) * 0.5;
      this.fdnBufs[0][this.fdnIdx[0]] = 0.5 * (d0 + d1 + d2 + d3) * fb + tL * 0.5;
      this.fdnBufs[1][this.fdnIdx[1]] = 0.5 * (d0 - d1 + d2 - d3) * fb + tR * 0.5;
      this.fdnBufs[2][this.fdnIdx[2]] = 0.5 * (d0 + d1 - d2 - d3) * fb + inM * 0.5;
      this.fdnBufs[3][this.fdnIdx[3]] = 0.5 * (d0 - d1 - d2 + d3) * fb - inM * 0.45;
      for (let c = 0; c < 4; c++) this.fdnIdx[c] = (this.fdnIdx[c] + 1) % this.fdnBufs[c].length;

      const wetMix = sm.space * 0.5;
      let sL = Math.tanh((tL * (1 - sm.space * 0.2) + (d0 + d2) * 0.55 * wetMix) * 1.15) * this.gateEnv;
      let sR = Math.tanh((tR * (1 - sm.space * 0.2) + (d1 + d3) * 0.55 * wetMix) * 1.15) * this.gateEnv;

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
  registerProcessor('nbt-kiln', NbtKilnProcessor);
}
