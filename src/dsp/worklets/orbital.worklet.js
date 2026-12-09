// NBT VST PACK — ORBITAL: Morphing Band-Limited Wavetable Synthesizer (AudioWorkletProcessor)
// 8 voices, mipmapped additive wavetables (zero aliasing), 5-voice stereo unison,
// ZDF/TPT resonant SVF filter, morph LFO, ADSR, integrated stereo FDN space.

class NbtOrbitalProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.sr = typeof sampleRate === 'number' ? sampleRate : 48000;
    this.invSr = 1 / this.sr;
    this.frameCounter = 0;
    this.blockCount = 0;
    this.offlineMode = false;

    this.params = {
      morph: 0.28,
      unison: 0.45,
      lfoRate: 1.4,
      lfoDepth: 0.22,
      cutoff: 4200,
      resonance: 0.28,
      filterEnv: 0.48,
      attack: 0.008,
      decay: 0.42,
      sustain: 0.55,
      release: 0.55,
      space: 0.34,
    };
    this.smooth = {
      morph: 0.28,
      unison: 0.45,
      cutoff: 4200,
      resonance: 0.28,
      space: 0.34,
    };

    this.pitchBend = 0;
    this.modWheel = 0;
    this.gateTarget = 1;
    this.gateEnv = 1;
    this.lfoPhase = 0;
    this.voiceAge = 0;

    // Scheduled event queue for deterministic OfflineAudioContext rendering
    this.queue = [];
    this.queueIdx = 0;

    // Build 8 band-limited mipmapped wavetables (2048 samples each, 7 mip levels)
    this.tableSize = 1024;
    this.numFrames = 8;
    this.numMips = 7;
    this.maxHarmonicsByMip = [96, 48, 24, 12, 6, 3, 1];
    this.tables = this._buildWavetables();

    // 8 polyphonic voices
    this.voices = [];
    for (let i = 0; i < 8; i++) {
      this.voices.push({
        active: false,
        note: -1,
        vel: 0,
        age: 0,
        freq: 220,
        phases: new Float64Array(5),
        env: 0,
        envStage: 0, // 0=off, 1=atk, 2=dec, 3=sus, 4=rel
        fEnv: 0,
        fEnvStage: 0,
        ic1eqL: 0, ic2eqL: 0,
        ic1eqR: 0, ic2eqR: 0,
        pan: 0,
      });
    }

    // 4-channel Hadamard FDN stereo reverb
    const baseLens = [0.0297, 0.0371, 0.0411, 0.0437];
    this.fdnBufs = baseLens.map((sec) => new Float32Array(Math.max(64, Math.round(sec * this.sr))));
    this.fdnIdx = [0, 0, 0, 0];
    this.fdnLp = [0, 0, 0, 0];

    // DC blocker
    this.dcX1L = 0; this.dcY1L = 0;
    this.dcX1R = 0; this.dcY1R = 0;
    this.lastReportedVoices = -1;

    this.port.onmessage = (e) => this._onMessage(e.data);
  }

  _buildWavetables() {
    const N = this.tableSize;
    const twoPiOverN = (2 * Math.PI) / N;
    const frames = [];

    for (let f = 0; f < this.numFrames; f++) {
      const mips = [];
      for (let m = 0; m < this.numMips; m++) {
        const maxH = this.maxHarmonicsByMip[m];
        const buf = new Float32Array(N + 1);
        for (let h = 1; h <= maxH; h++) {
          let amp = 0;
          let phase = 0;
          switch (f) {
            case 0: // Warm Sine + 2nd/3rd gentle harmonics
              amp = h === 1 ? 1.0 : h === 2 ? 0.16 : h === 3 ? 0.07 : 0;
              break;
            case 1: // Classic warm analog saw
              amp = 1 / h;
              break;
            case 2: // Hollow odd-harmonic PWM / reed
              amp = (h % 2 === 1) ? (1 / h) * (1 + 0.35 * Math.sin(h * 0.6)) : 0.18 / h;
              break;
            case 3: // Vocal formant wavetable
              amp = (Math.exp(-Math.pow((h - 3) / 1.8, 2)) + 0.7 * Math.exp(-Math.pow((h - 9) / 2.6, 2)) + 0.45 / h) / Math.pow(h, 0.35);
              break;
            case 4: // Glassy FM bell spectrum
              amp = (h === 1 ? 0.9 : 0) + (h === 2 ? 0.35 : 0) + (h === 5 ? 0.42 : 0) + (h === 7 ? 0.3 : 0) + (h === 11 ? 0.22 : 0) + 0.12 / (h * 0.9);
              phase = h * 0.45;
              break;
            case 5: // Resonant sync wave
              amp = Math.exp(-Math.pow((h - 6) / 3.2, 2)) * 0.85 + 0.6 / h;
              break;
            case 6: // Bright metallic supersaw cluster
              amp = (1 / Math.pow(h, 0.75)) * (0.7 + 0.3 * Math.cos(h * 1.1));
              phase = (h * h) * 0.13;
              break;
            case 7: // Deep sub-organ octave stack
              amp = (h === 1 || h === 2 || h === 4 || h === 8) ? 0.75 / Math.sqrt(h) : 0.2 / h;
              break;
          }
          if (Math.abs(amp) < 1e-5) continue;
          // Gibbs smoothing near band limit
          const rolloff = Math.cos((Math.PI * 0.48 * (h - 1)) / Math.max(1, maxH));
          const wAmp = amp * Math.max(0, rolloff);
          for (let i = 0; i < N; i++) {
            buf[i] += wAmp * Math.sin(twoPiOverN * i * h + phase);
          }
        }
        // Normalize peak to 0.95
        let peak = 0;
        for (let i = 0; i < N; i++) {
          const a = Math.abs(buf[i]);
          if (a > peak) peak = a;
        }
        const norm = peak > 1e-6 ? 0.95 / peak : 1;
        for (let i = 0; i < N; i++) buf[i] *= norm;
        buf[N] = buf[0]; // wrap-around guard sample
        mips.push(buf);
      }
      frames.push(mips);
    }
    return frames;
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
          if (v.active) { v.envStage = 4; v.fEnvStage = 4; }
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
          v.active = false; v.env = 0; v.envStage = 0; v.fEnv = 0;
          v.ic1eqL = v.ic2eqL = v.ic1eqR = v.ic2eqR = 0;
        }
        for (const b of this.fdnBufs) b.fill(0);
        this.fdnLp.fill(0);
        this.dcX1L = this.dcY1L = this.dcX1R = this.dcY1R = 0;
        break;
    }
  }

  _noteOn(note, vel) {
    // Prefer re-using same note, then inactive voice, then quietest/oldest releasing voice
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
        const score = (v.envStage === 4 ? 0 : 100) + v.env * 50 + v.age * 0.0001;
        if (score < bestScore) { bestScore = score; chosen = v; }
      }
    }

    chosen.active = true;
    chosen.note = note;
    chosen.vel = Math.max(0.05, Math.min(1, vel));
    chosen.age = ++this.voiceAge;
    chosen.freq = 440 * Math.pow(2, (note - 69) / 12);
    // Spread stereo pan slightly across keyboard
    chosen.pan = Math.max(-0.55, Math.min(0.55, (note - 60) * 0.018));
    // Randomized subtle initial unison phases to avoid phase-cancellation spikes
    for (let u = 0; u < 5; u++) {
      chosen.phases[u] = (u * 0.193 + (this.voiceAge * 0.137)) % 1;
    }
    chosen.envStage = 1;
    chosen.fEnvStage = 1;
  }

  _noteOff(note) {
    for (const v of this.voices) {
      if (v.active && v.note === note && v.envStage !== 4) {
        v.envStage = 4;
        v.fEnvStage = 4;
      }
    }
  }

  _sampleTable(frameIdx, mipIdx, phase) {
    const buf = this.tables[frameIdx][mipIdx];
    const pos = phase * this.tableSize;
    const idx = pos | 0;
    const frac = pos - idx;
    return buf[idx] + (buf[idx + 1] - buf[idx]) * frac;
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

    const atkInc = 1 / Math.max(2, p.attack * sr);
    const decCoeff = 1 - Math.exp(-3.5 / Math.max(16, p.decay * sr));
    const relCoeff = 1 - Math.exp(-4.0 / Math.max(16, p.release * sr));
    const fDecCoeff = 1 - Math.exp(-4.5 / Math.max(16, (p.decay * 0.85) * sr));
    const sus = p.sustain;
    const fEnvAmt = p.filterEnv;
    const lfoInc = p.lfoRate * invSr;
    const lfoDepth = Math.min(1, p.lfoDepth + this.modWheel * 0.45);
    const bendMult = Math.pow(2, (this.pitchBend * 2) / 12);

    const detunes = [0, -1, 1, -0.52, 0.52];
    const uniPansL = [0.707, 0.96, 0.28, 0.82, 0.56];
    const uniPansR = [0.707, 0.28, 0.96, 0.56, 0.82];

    const gateCoeff = 1 - Math.exp(-1 / (sr * 0.004));
    const maxFrame = this.numFrames - 1;

    for (let i = 0; i < len; i++) {
      const curFrame = this.frameCounter + i;
      while (this.queueIdx < this.queue.length && this.queue[this.queueIdx].frame <= curFrame) {
        this._dispatchEvent(this.queue[this.queueIdx++]);
      }

      // Smooth key params
      sm.morph += (p.morph - sm.morph) * 0.004;
      sm.unison += (p.unison - sm.unison) * 0.004;
      sm.cutoff += (p.cutoff - sm.cutoff) * 0.006;
      sm.resonance += (p.resonance - sm.resonance) * 0.005;
      sm.space += (p.space - sm.space) * 0.004;
      this.gateEnv += (this.gateTarget - this.gateEnv) * gateCoeff;

      this.lfoPhase += lfoInc;
      if (this.lfoPhase >= 1) this.lfoPhase -= 1;
      const lfoVal = Math.sin(this.lfoPhase * 6.28318530718);

      const morphPos = Math.max(0, Math.min(1, sm.morph + this.modWheel * 0.35 + lfoVal * lfoDepth * 0.32)) * maxFrame;
      const frameA = Math.min(maxFrame - 1, morphPos | 0);
      const frameB = frameA + 1;
      const frameFrac = morphPos - frameA;

      const uniAmt = sm.unison;
      const detuneMax = 0.002 + uniAmt * 0.014; // up to ~24 cents spread
      const sideGain = uniAmt * 0.52;
      const uniNorm = 1 / (1 + sideGain * 2.2);

      let mixL = 0;
      let mixR = 0;

      for (let vi = 0; vi < 8; vi++) {
        const v = this.voices[vi];
        if (!v.active) continue;

        // Amp ADSR
        if (v.envStage === 1) {
          v.env += atkInc;
          if (v.env >= 1) { v.env = 1; v.envStage = 2; }
        } else if (v.envStage === 2) {
          v.env += (sus - v.env) * decCoeff;
          if (Math.abs(v.env - sus) < 0.0005) { v.env = sus; v.envStage = 3; }
        } else if (v.envStage === 4) {
          v.env *= (1 - relCoeff);
          if (v.env < 0.0003) {
            v.active = false;
            v.env = 0;
            v.envStage = 0;
            continue;
          }
        }

        // Filter envelope
        if (v.fEnvStage === 1) {
          v.fEnv += atkInc * 1.4;
          if (v.fEnv >= 1) { v.fEnv = 1; v.fEnvStage = 2; }
        } else if (v.fEnvStage === 2) {
          v.fEnv += (sus * 0.35 - v.fEnv) * fDecCoeff;
        } else if (v.fEnvStage === 4) {
          v.fEnv *= (1 - relCoeff);
        }

        const baseFreq = v.freq * bendMult;
        // Select band-limited mipmap based on frequency
        let mip = 0;
        if (baseFreq > 220) mip = 1;
        if (baseFreq > 440) mip = 2;
        if (baseFreq > 880) mip = 3;
        if (baseFreq > 1760) mip = 4;
        if (baseFreq > 3520) mip = 5;
        if (baseFreq > 7040) mip = 6;

        let oscL = 0;
        let oscR = 0;
        const activeUnis = uniAmt > 0.02 ? 5 : 1;

        for (let u = 0; u < activeUnis; u++) {
          const uFreq = baseFreq * (1 + detunes[u] * detuneMax);
          let ph = v.phases[u] + uFreq * invSr;
          if (ph >= 1) ph -= (ph | 0);
          v.phases[u] = ph;

          const sA = this._sampleTable(frameA, mip, ph);
          const sB = this._sampleTable(frameB, mip, ph);
          const s = sA + (sB - sA) * frameFrac;

          const w = u === 0 ? 1.0 : sideGain;
          oscL += s * w * uniPansL[u];
          oscR += s * w * uniPansR[u];
        }
        oscL *= uniNorm;
        oscR *= uniNorm;

        // ZDF/TPT State Variable Filter (Lowpass with gentle resonance saturation)
        const keyTrack = Math.pow(baseFreq / 261.63, 0.35);
        const modOct = fEnvAmt * v.fEnv * 4.0 + (v.vel - 0.5) * 1.2;
        const fc = Math.max(40, Math.min(sr * 0.42, sm.cutoff * keyTrack * Math.pow(2, modOct)));
        const g = Math.tan(Math.PI * fc * invSr);
        const k = 2.0 - sm.resonance * 1.88;
        const a1 = 1 / (1 + g * (g + k));
        const a2 = g * a1;
        const a3 = g * a2;

        // Left SVF
        const v3L = oscL - v.ic2eqL;
        const v1L = a1 * v.ic1eqL + a2 * v3L;
        const v2L = v.ic2eqL + a2 * v.ic1eqL + a3 * v3L;
        v.ic1eqL = Math.tanh((2 * v1L - v.ic1eqL) * 0.95) * 1.052;
        v.ic2eqL = 2 * v2L - v.ic2eqL;

        // Right SVF
        const v3R = oscR - v.ic2eqR;
        const v1R = a1 * v.ic1eqR + a2 * v3R;
        const v2R = v.ic2eqR + a2 * v.ic1eqR + a3 * v3R;
        v.ic1eqR = Math.tanh((2 * v1R - v.ic1eqR) * 0.95) * 1.052;
        v.ic2eqR = 2 * v2R - v.ic2eqR;

        const gain = v.env * (0.4 + 0.6 * v.vel) * 0.88;
        const pL = 1 - Math.max(0, v.pan);
        const pR = 1 + Math.min(0, v.pan);
        mixL += v2L * gain * pL;
        mixR += v2R * gain * pR;
      }

      // 4-channel Hadamard FDN stereo reverb
      const fb = 0.58 + sm.space * 0.28;
      const damp = 0.42;
      const r0 = this.fdnBufs[0][this.fdnIdx[0]];
      const r1 = this.fdnBufs[1][this.fdnIdx[1]];
      const r2 = this.fdnBufs[2][this.fdnIdx[2]];
      const r3 = this.fdnBufs[3][this.fdnIdx[3]];

      this.fdnLp[0] += (r0 - this.fdnLp[0]) * damp;
      this.fdnLp[1] += (r1 - this.fdnLp[1]) * damp;
      this.fdnLp[2] += (r2 - this.fdnLp[2]) * damp;
      this.fdnLp[3] += (r3 - this.fdnLp[3]) * damp;

      const d0 = this.fdnLp[0], d1 = this.fdnLp[1], d2 = this.fdnLp[2], d3 = this.fdnLp[3];
      // Orthonormal Hadamard matrix (scale 0.5)
      const h0 = 0.5 * (d0 + d1 + d2 + d3);
      const h1 = 0.5 * (d0 - d1 + d2 - d3);
      const h2 = 0.5 * (d0 + d1 - d2 - d3);
      const h3 = 0.5 * (d0 - d1 - d2 + d3);

      const inM = (mixL + mixR) * 0.5;
      this.fdnBufs[0][this.fdnIdx[0]] = h0 * fb + mixL * 0.5;
      this.fdnBufs[1][this.fdnIdx[1]] = h1 * fb + mixR * 0.5;
      this.fdnBufs[2][this.fdnIdx[2]] = h2 * fb + inM * 0.5;
      this.fdnBufs[3][this.fdnIdx[3]] = h3 * fb - inM * 0.45;

      for (let c = 0; c < 4; c++) {
        this.fdnIdx[c] = (this.fdnIdx[c] + 1) % this.fdnBufs[c].length;
      }

      const wetL = (d0 + d2) * 0.55;
      const wetR = (d1 + d3) * 0.55;
      const wetMix = sm.space * 0.52;
      const dryMix = 1 - sm.space * 0.22;

      let sL = Math.tanh((mixL * dryMix + wetL * wetMix) * 1.12) * this.gateEnv;
      let sR = Math.tanh((mixR * dryMix + wetR * wetMix) * 1.12) * this.gateEnv;

      // DC block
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
  registerProcessor('nbt-orbital', NbtOrbitalProcessor);
}
