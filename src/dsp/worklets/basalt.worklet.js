// NBT VST PACK — BASALT: Monophonic Acid & 4-Pole Ladder Bass Synth (AudioWorkletProcessor)
// Monophonic with last-note priority + legato note stack, PolyBLEP morphable saw/square + sub osc,
// 2x-oversampled 4-pole nonlinear transistor ladder filter, 303 accent & glide, acid overdrive,
// tight stereo micro-delay, and built-in 16-step acid pattern sequencer.

class NbtBasaltProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.sr = typeof sampleRate === 'number' ? sampleRate : 48000;
    this.invSr = 1 / this.sr;
    this.frameCounter = 0;
    this.blockCount = 0;
    this.offlineMode = false;

    this.params = {
      waveform: 0.12,
      sub: 0.42,
      glide: 0.055,
      cutoff: 680,
      resonance: 0.68,
      envMod: 0.72,
      envDecay: 0.28,
      accent: 0.66,
      drive: 0.44,
      playing: 0,
      bpm: 124,
      pattern: 0,
    };
    this.smooth = {
      waveform: 0.12,
      sub: 0.42,
      cutoff: 680,
      resonance: 0.68,
      envMod: 0.72,
      drive: 0.44,
    };

    this.pitchBend = 0;
    this.modWheel = 0;
    this.gateTarget = 1;
    this.gateEnv = 1;
    this.queue = [];
    this.queueIdx = 0;

    // Monophonic voice state + legato note stack
    this.noteStack = [];
    this.gate = false;
    this.currentNote = 36;
    this.currentFreq = 65.406;
    this.targetFreq = 65.406;
    this.glideActive = false;
    this.phase = 0;
    this.subPhase = 0;
    this.ampEnv = 0;
    this.filtEnv = 0;
    this.accentEnv = 0;
    this.vel = 0.8;

    // 4-pole nonlinear ladder filter state
    this.st1 = 0; this.st2 = 0; this.st3 = 0; this.st4 = 0;

    // Tight stereo acid slap delay (subtle width while keeping sub mono)
    this.delLenL = Math.max(128, Math.round(this.sr * 0.181));
    this.delLenR = Math.max(128, Math.round(this.sr * 0.242));
    this.delBufL = new Float32Array(this.delLenL);
    this.delBufR = new Float32Array(this.delLenR);
    this.delIdxL = 0;
    this.delIdxR = 0;
    this.delHpL = 0;
    this.delHpR = 0;

    // 4 classic 16-step 303 acid patterns: [note (0=rest), accent (0|1), slide (0|1)]
    this.patterns = [
      // 0: Acid 303 (D minor hypnotic squelch)
      [
        [38, 1, 0], [38, 0, 0], [50, 1, 1], [38, 0, 0],
        [41, 0, 0], [38, 0, 1], [45, 1, 0], [0, 0, 0],
        [38, 1, 0], [50, 0, 1], [48, 1, 0], [38, 0, 0],
        [43, 0, 1], [45, 1, 0], [41, 0, 0], [36, 1, 1],
      ],
      // 1: Magma Pulse (aggressive octave jump)
      [
        [36, 1, 0], [0, 0, 0], [48, 1, 1], [36, 0, 0],
        [39, 1, 0], [36, 0, 0], [43, 0, 1], [46, 1, 0],
        [36, 1, 0], [36, 0, 0], [48, 0, 1], [43, 1, 0],
        [39, 0, 0], [41, 1, 1], [43, 0, 0], [34, 1, 0],
      ],
      // 2: Obsidian Arp (liquid gliding funk)
      [
        [33, 1, 0], [45, 0, 1], [40, 0, 0], [48, 1, 0],
        [33, 0, 0], [43, 1, 1], [45, 0, 0], [0, 0, 0],
        [33, 1, 0], [40, 0, 0], [45, 1, 1], [52, 1, 0],
        [48, 0, 1], [45, 0, 0], [43, 1, 0], [40, 0, 1],
      ],
      // 3: Sub Roller (deep dark minimal roller)
      [
        [38, 1, 0], [0, 0, 0], [38, 0, 0], [41, 0, 1],
        [38, 0, 0], [0, 0, 0], [45, 1, 0], [38, 0, 0],
        [38, 1, 0], [0, 0, 0], [36, 0, 1], [38, 0, 0],
        [43, 1, 0], [41, 0, 0], [38, 0, 1], [0, 0, 0],
      ],
    ];

    this.seqStep = -1;
    this.seqSamplesUntilNext = 0;
    this.seqGateRemaining = 0;
    this.wasPlaying = false;
    this.lastReportedStep = -1;
    this.lastReportedVoices = -1;

    this.dcX1L = 0; this.dcY1L = 0;
    this.dcX1R = 0; this.dcY1R = 0;

    this.port.onmessage = (e) => this._onMessage(e.data);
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
        this.noteStack.length = 0;
        this.gate = false;
        this.params.playing = 0;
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
        this.noteStack.length = 0;
        this.gate = false;
        this.ampEnv = 0;
        this.filtEnv = 0;
        this.accentEnv = 0;
        this.st1 = this.st2 = this.st3 = this.st4 = 0;
        this.delBufL.fill(0); this.delBufR.fill(0);
        this.seqStep = -1; this.seqSamplesUntilNext = 0; this.seqGateRemaining = 0;
        this.wasPlaying = false;
        this.dcX1L = this.dcY1L = this.dcX1R = this.dcY1R = 0;
        break;
    }
  }

  _triggerMonoNote(note, vel, slide) {
    const freq = 440 * Math.pow(2, (note - 69) / 12);
    this.currentNote = note;
    this.targetFreq = freq;
    if (!slide && !this.gate) {
      this.currentFreq = freq;
    }
    this.glideActive = slide || this.gate;
    this.vel = Math.max(0.1, Math.min(1, vel));
    this.gate = true;

    if (!slide) {
      this.filtEnv = 1.0;
      const isAccent = vel > 0.78;
      this.accentEnv = isAccent ? 1.0 : Math.max(this.accentEnv * 0.4, vel * 0.35);
    }
  }

  _noteOn(note, vel) {
    const alreadyHeld = this.noteStack.length > 0;
    // Remove duplicate if present
    const idx = this.noteStack.findIndex((n) => n.note === note);
    if (idx >= 0) this.noteStack.splice(idx, 1);
    this.noteStack.push({ note, vel });
    this._triggerMonoNote(note, vel, alreadyHeld);
  }

  _noteOff(note) {
    const idx = this.noteStack.findIndex((n) => n.note === note);
    if (idx >= 0) this.noteStack.splice(idx, 1);
    if (this.noteStack.length > 0) {
      const top = this.noteStack[this.noteStack.length - 1];
      this._triggerMonoNote(top.note, top.vel, true);
    } else {
      this.gate = false;
    }
  }

  _advanceSeqStep() {
    this.seqStep = (this.seqStep + 1) % 16;
    const patIdx = Math.max(0, Math.min(3, Math.round(this.params.pattern)));
    const stepData = this.patterns[patIdx][this.seqStep];
    const [note, acc, slide] = stepData;
    const stepSamples = (60 / Math.max(40, this.params.bpm) / 4) * this.sr;
    this.seqSamplesUntilNext += stepSamples;

    if (note > 0) {
      const vel = acc ? 0.96 : 0.65;
      this._triggerMonoNote(note, vel, slide === 1);
      // Slide holds gate past step boundary for legato glide
      this.seqGateRemaining = slide ? stepSamples * 1.15 : stepSamples * 0.58;
    } else {
      this.gate = false;
      this.seqGateRemaining = 0;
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

    const ampAtk = 1 - Math.exp(-1 / (0.0025 * sr));
    const ampRel = 1 - Math.exp(-1 / (0.045 * sr));
    const filtDec = Math.exp(-4.2 / Math.max(24, p.envDecay * sr));
    const accDec = Math.exp(-3.5 / Math.max(24, (p.envDecay * 0.65) * sr));
    const glideCoeff = p.glide > 0.002 ? (1 - Math.exp(-1 / (p.glide * sr))) : 1.0;
    const bendMult = Math.pow(2, (this.pitchBend * 2) / 12);
    const gateCoeff = 1 - Math.exp(-1 / (sr * 0.004));

    for (let i = 0; i < len; i++) {
      const curFrame = this.frameCounter + i;
      while (this.queueIdx < this.queue.length && this.queue[this.queueIdx].frame <= curFrame) {
        this._dispatchEvent(this.queue[this.queueIdx++]);
      }

      // Built-in 16-step acid sequencer
      const playing = p.playing >= 0.5;
      if (playing && !this.wasPlaying) {
        this.seqStep = -1;
        this.seqSamplesUntilNext = 0;
      } else if (!playing && this.wasPlaying && this.noteStack.length === 0) {
        this.gate = false;
      }
      this.wasPlaying = playing;

      if (playing) {
        if (this.seqSamplesUntilNext <= 0) {
          this._advanceSeqStep();
        }
        this.seqSamplesUntilNext -= 1;
        if (this.seqGateRemaining > 0) {
          this.seqGateRemaining -= 1;
          if (this.seqGateRemaining <= 0 && this.noteStack.length === 0) {
            this.gate = false;
          }
        }
      }

      sm.waveform += (p.waveform - sm.waveform) * 0.005;
      sm.sub += (p.sub - sm.sub) * 0.005;
      sm.cutoff += (p.cutoff - sm.cutoff) * 0.006;
      sm.resonance += (p.resonance - sm.resonance) * 0.005;
      sm.envMod += (p.envMod - sm.envMod) * 0.005;
      sm.drive += (p.drive - sm.drive) * 0.005;
      this.gateEnv += (this.gateTarget - this.gateEnv) * gateCoeff;

      // Exponential pitch glide
      if (this.glideActive && glideCoeff < 0.999) {
        this.currentFreq += (this.targetFreq - this.currentFreq) * glideCoeff;
      } else {
        this.currentFreq = this.targetFreq;
      }

      // Amp & Filter Envelopes
      const targetAmp = this.gate ? (0.72 + 0.28 * this.vel + this.accentEnv * p.accent * 0.24) : 0;
      this.ampEnv += (targetAmp - this.ampEnv) * (this.gate ? ampAtk : ampRel);
      this.filtEnv *= filtDec;
      this.accentEnv *= accDec;

      const freq = this.currentFreq * bendMult;
      const dt = Math.min(0.45, freq * invSr);
      const subDt = dt * 0.5;

      this.phase += dt;
      if (this.phase >= 1) this.phase -= 1;
      this.subPhase += subDt;
      if (this.subPhase >= 1) this.subPhase -= 1;

      // PolyBLEP Anti-Aliased Saw + Square morph
      const saw = 2 * this.phase - 1 - this._polyBlep(this.phase, dt);
      let sq = this.phase < 0.5 ? 1 : -1;
      sq += this._polyBlep(this.phase, dt);
      sq -= this._polyBlep((this.phase + 0.5) % 1, dt);

      const mainOsc = saw * (1 - sm.waveform) + sq * sm.waveform;
      // Clean sub oscillator (-1 octave rounded square/sine hybrid)
      let subSq = this.subPhase < 0.5 ? 1 : -1;
      subSq += this._polyBlep(this.subPhase, subDt);
      subSq -= this._polyBlep((this.subPhase + 0.5) % 1, subDt);
      const subOsc = subSq * 0.55 + Math.sin(this.subPhase * 6.28318530718) * 0.45;

      const oscSig = (mainOsc * 0.85 + subOsc * sm.sub * 0.72) * (1 + sm.drive * 0.45);

      // 2x Oversampled 4-Pole Nonlinear Transistor Ladder Filter (Huovilainen/Stilson-Smith)
      const accBoost = this.accentEnv * p.accent;
      const envOct = (sm.envMod * 4.2 + accBoost * 2.1) * this.filtEnv + this.modWheel * 2.5;
      const fc = Math.max(45, Math.min(sr * 0.38, sm.cutoff * Math.pow(2, envOct)));
      const g = Math.min(0.88, 1 - Math.exp(-Math.PI * fc * invSr)); // 2x oversampled cutoff step
      const resK = Math.min(3.85, (sm.resonance + accBoost * 0.14) * 3.85);
      // Bass resonance compensation so high resonance doesn't lose low end!
      const comp = 1 + resK * 0.18;

      let fltOut = 0;
      for (let os = 0; os < 2; os++) {
        const fbIn = oscSig * comp - resK * Math.tanh(this.st4 * 1.15);
        const inp = Math.tanh(fbIn * 0.92);
        this.st1 += g * (inp - Math.tanh(this.st1));
        this.st2 += g * (Math.tanh(this.st1) - Math.tanh(this.st2));
        this.st3 += g * (Math.tanh(this.st2) - Math.tanh(this.st3));
        this.st4 += g * (Math.tanh(this.st3) - Math.tanh(this.st4));
        fltOut = this.st4;
      }

      // Asymmetric acid tube/diode overdrive + VCA
      const drvGain = 1.0 + sm.drive * 3.6 + accBoost * 0.6;
      const driven = Math.tanh(fltOut * drvGain + 0.08 * sm.drive) - Math.tanh(0.08 * sm.drive);
      const mono = driven * this.ampEnv * (0.68 / (1 + sm.drive * 0.35));

      // Subtle high-passed stereo ping-pong micro-delay (keeps bass dead center!)
      const dL = this.delBufL[this.delIdxL];
      const dR = this.delBufR[this.delIdxR];
      this.delHpL += (mono - this.delHpL) * 0.06;
      this.delHpR += (mono - this.delHpR) * 0.06;
      const hiSig = mono - this.delHpL;
      this.delBufL[this.delIdxL] = hiSig * 0.3 + dR * 0.28;
      this.delBufR[this.delIdxR] = hiSig * 0.26 + dL * 0.28;
      this.delIdxL = (this.delIdxL + 1) % this.delLenL;
      this.delIdxR = (this.delIdxR + 1) % this.delLenR;

      let sL = Math.tanh((mono + dL * 0.24) * 1.1) * this.gateEnv;
      let sR = Math.tanh((mono + dR * 0.24) * 1.1) * this.gateEnv;

      const yL = sL - this.dcX1L + 0.996 * this.dcY1L;
      this.dcX1L = sL; this.dcY1L = yL;
      const yR = sR - this.dcX1R + 0.996 * this.dcY1R;
      this.dcX1R = sR; this.dcY1R = yR;

      outL[i] = yL;
      if (outR !== outL) outR[i] = yR;
    }

    this.frameCounter += len;
    this.blockCount++;
    if (!this.offlineMode && (this.blockCount & 7) === 0) {
      const curStep = p.playing >= 0.5 ? this.seqStep : -1;
      const activeVoices = this.ampEnv > 0.005 ? 1 : 0;
      if (curStep !== this.lastReportedStep || activeVoices !== this.lastReportedVoices) {
        this.lastReportedStep = curStep;
        this.lastReportedVoices = activeVoices;
        this.port.postMessage({ type: 'telemetry', activeVoices, currentStep: curStep });
      }
    }

    return true;
  }
}

if (typeof registerProcessor === 'function') {
  registerProcessor('nbt-basalt', NbtBasaltProcessor);
}
