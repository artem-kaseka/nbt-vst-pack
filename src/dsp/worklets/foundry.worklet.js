// NBT VST PACK — FOUNDRY: Synthesized Drum Machine + 16-Step Sequencer (AudioWorkletProcessor)
// 8 fully synthesized drum voices (Kick, Rimshot, Snare, Clap, Closed Hat, Metal Perc, Low Tom, Open Hat),
// hi-hat choke group, 16-step internal sequencer with 4 preset patterns + swing + live editing,
// warm forge saturation bus + tight room ambience.

class NbtFoundryProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.sr = typeof sampleRate === 'number' ? sampleRate : 48000;
    this.invSr = 1 / this.sr;
    this.frameCounter = 0;
    this.blockCount = 0;
    this.offlineMode = false;
    this.rngState = 0x7f4a7c15;

    this.params = {
      playing: 0,
      bpm: 124,
      swing: 0.14,
      pattern: 0,
      kickTune: 0,
      kickDecay: 0.36,
      snareTune: 0,
      snareSnap: 0.68,
      hatDecay: 0.12,
      drive: 0.32,
    };
    this.smooth = { drive: 0.32 };

    this.modWheel = 0;
    this.gateTarget = 1;
    this.gateEnv = 1;
    this.queue = [];
    this.queueIdx = 0;

    // 4 built-in 8x16 velocity matrices:
    // Rows: 0=Kick, 1=Rim, 2=Snare, 3=Clap, 4=ClosedHat, 5=Perc, 6=Tom, 7=OpenHat
    this.presetPatterns = [
      // 0: Forge Electro (punchy driving electro-house groove)
      [
        [1.0, 0, 0, 0, 0.92, 0, 0, 0.35, 0.96, 0, 0.55, 0, 0.92, 0, 0, 0.3], // Kick
        [0, 0, 0, 0.6, 0, 0, 0, 0, 0, 0, 0, 0.55, 0, 0, 0.65, 0],            // Rim
        [0, 0, 0, 0, 0.95, 0, 0, 0, 0, 0, 0, 0, 0.98, 0, 0, 0.4],            // Snare
        [0, 0, 0, 0, 0.72, 0, 0, 0, 0, 0, 0, 0, 0.78, 0, 0, 0],              // Clap
        [0.85, 0.35, 0.65, 0.4, 0.8, 0.38, 0, 0.45, 0.85, 0.35, 0.68, 0.4, 0.8, 0.4, 0, 0.52], // CH
        [0, 0, 0.55, 0, 0, 0, 0, 0, 0, 0.48, 0, 0, 0, 0, 0.6, 0],            // Perc
        [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.55, 0.72, 0],              // Tom
        [0, 0, 0, 0, 0, 0, 0.76, 0, 0, 0, 0, 0, 0, 0, 0.82, 0],              // OH
      ],
      // 1: Iron Break (syncopated breakbeat)
      [
        [1.0, 0, 0, 0.5, 0, 0, 0.85, 0, 0, 0, 0.95, 0, 0, 0, 0.45, 0],
        [0, 0, 0.5, 0, 0, 0, 0, 0.65, 0, 0.55, 0, 0, 0, 0, 0, 0.6],
        [0, 0, 0, 0, 1.0, 0, 0, 0.35, 0, 0.4, 0, 0, 0.95, 0, 0, 0],
        [0, 0, 0, 0, 0.6, 0, 0, 0, 0, 0, 0, 0, 0.82, 0, 0, 0],
        [0.8, 0.45, 0.75, 0.45, 0.85, 0.45, 0.72, 0.45, 0.8, 0.45, 0.75, 0.45, 0.85, 0.45, 0, 0.55],
        [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.65, 0, 0, 0, 0],
        [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.65, 0, 0.75],
        [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.85, 0],
      ],
      // 2: Sub Industrial (heavy four-on-the-floor + industrial claps/hats)
      [
        [1.0, 0, 0, 0, 1.0, 0, 0, 0, 1.0, 0, 0, 0, 1.0, 0, 0.55, 0],
        [0, 0, 0, 0, 0, 0, 0.6, 0, 0, 0, 0, 0, 0, 0, 0.6, 0],
        [0, 0, 0, 0, 0.75, 0, 0, 0, 0, 0, 0, 0, 0.85, 0, 0, 0],
        [0, 0, 0, 0, 0.95, 0, 0, 0, 0, 0, 0, 0, 0.95, 0, 0, 0.5],
        [0.45, 0.45, 0.8, 0.45, 0.45, 0.45, 0.8, 0.45, 0.45, 0.45, 0.8, 0.45, 0.45, 0.45, 0, 0.5],
        [0, 0, 0, 0.7, 0, 0, 0, 0, 0, 0, 0.72, 0, 0, 0, 0, 0],
        [0, 0, 0, 0, 0, 0, 0, 0.68, 0, 0, 0, 0, 0, 0, 0, 0.75],
        [0, 0, 0.78, 0, 0, 0, 0, 0, 0, 0, 0.78, 0, 0, 0, 0.85, 0],
      ],
      // 3: Minimal Pulse
      [
        [0.95, 0, 0, 0, 0, 0, 0.78, 0, 0.92, 0, 0, 0, 0, 0, 0.6, 0],
        [0, 0, 0, 0.75, 0, 0, 0, 0, 0, 0, 0.72, 0, 0, 0.6, 0, 0],
        [0, 0, 0, 0, 0.88, 0, 0, 0, 0, 0, 0, 0, 0.9, 0, 0, 0],
        [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.72, 0, 0, 0],
        [0.7, 0, 0.55, 0.35, 0.7, 0, 0.55, 0.35, 0.7, 0, 0.55, 0.35, 0.7, 0, 0.55, 0.45],
        [0, 0.6, 0, 0, 0, 0.55, 0, 0, 0, 0.62, 0, 0, 0, 0, 0, 0.55],
        [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.7, 0, 0, 0, 0],
        [0, 0, 0, 0, 0, 0, 0, 0.62, 0, 0, 0, 0, 0, 0, 0, 0],
      ],
    ];

    this.activePattern = this._clonePattern(0);
    this.loadedPatternIdx = 0;

    // Sequencer state
    this.seqStep = -1;
    this.seqSamplesUntilNext = 0;
    this.wasPlaying = false;
    this.lastReportedStep = -1;

    // Drum voices state
    this.kick = { active: false, phase: 0, env: 0, pitchEnv: 0, clickEnv: 0, vel: 1 };
    this.rim = { active: false, p1: 0, p2: 0, env: 0, clickEnv: 0, vel: 1 };
    this.snare = { active: false, p1: 0, p2: 0, bodyEnv: 0, noiseEnv: 0, vel: 1, hpState: 0, bp1: 0, bp2: 0 };
    this.clap = { active: false, t: 0, env: 0, vel: 1, bp1: 0, bp2: 0 };
    this.cHat = { active: false, env: 0, vel: 1, hp1: 0, hp2: 0 };
    this.oHat = { active: false, env: 0, vel: 1, hp1: 0, hp2: 0 };
    this.tom = { active: false, phase: 0, env: 0, pitchEnv: 0, vel: 1 };
    this.perc = { active: false, p1: 0, p2: 0, env: 0, vel: 1 };

    // Shared 808-style 6-oscillator metallic cluster phases for hats
    this.hatPhases = new Float64Array(6);
    this.hatFreqs = [205.3, 304.4, 369.6, 522.7, 540.0, 800.0];

    // Tight studio room ambience (2 short stereo taps)
    this.roomLenL = Math.round(0.017 * this.sr);
    this.roomLenR = Math.round(0.023 * this.sr);
    this.roomBufL = new Float32Array(this.roomLenL);
    this.roomBufR = new Float32Array(this.roomLenR);
    this.roomIdxL = 0;
    this.roomIdxR = 0;
    this.roomLpL = 0;
    this.roomLpR = 0;

    this.dcX1L = 0; this.dcY1L = 0;
    this.dcX1R = 0; this.dcY1R = 0;

    this.port.onmessage = (e) => this._onMessage(e.data);
  }

  _clonePattern(idx) {
    const src = this.presetPatterns[Math.max(0, Math.min(3, idx | 0))];
    return src.map((row) => row.slice());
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
        this._triggerMidiNote(msg.note | 0, typeof msg.velocity === 'number' ? msg.velocity : 0.9);
        break;
      case 'noteOff':
        break;
      case 'allNotesOff':
        this.params.playing = 0;
        break;
      case 'param':
        if (msg.paramId in this.params && typeof msg.value === 'number') {
          this.params[msg.paramId] = msg.value;
          if (msg.paramId === 'pattern') {
            const pIdx = Math.max(0, Math.min(3, Math.round(msg.value)));
            if (pIdx !== this.loadedPatternIdx) {
              this.loadedPatternIdx = pIdx;
              this.activePattern = this._clonePattern(pIdx);
            }
          }
        }
        break;
      case 'params':
        if (msg.params) {
          for (const k in msg.params) {
            if (k in this.params) this.params[k] = msg.params[k];
          }
          const pIdx = Math.max(0, Math.min(3, Math.round(this.params.pattern)));
          if (pIdx !== this.loadedPatternIdx) {
            this.loadedPatternIdx = pIdx;
            this.activePattern = this._clonePattern(pIdx);
          }
        }
        break;
      case 'drumStep': {
        const v = msg.voiceIndex | 0;
        const s = msg.stepIndex | 0;
        if (v >= 0 && v < 8 && s >= 0 && s < 16) {
          this.activePattern[v][s] = Math.max(0, Math.min(1, msg.velocity || 0));
        }
        break;
      }
      case 'modWheel':
        this.modWheel = Math.max(0, Math.min(1, msg.value || 0));
        break;
      case 'gate':
        this.gateTarget = msg.value > 0.5 ? 1 : 0;
        break;
      case 'reset':
        this.frameCounter = 0;
        this.queueIdx = 0;
        this.rngState = 0x7f4a7c15;
        this.seqStep = -1;
        this.seqSamplesUntilNext = 0;
        this.wasPlaying = false;
        this.kick.active = this.rim.active = this.snare.active = this.clap.active = false;
        this.cHat.active = this.oHat.active = this.tom.active = this.perc.active = false;
        this.roomBufL.fill(0); this.roomBufR.fill(0);
        this.dcX1L = this.dcY1L = this.dcX1R = this.dcY1R = 0;
        break;
    }
  }

  _triggerMidiNote(note, vel) {
    // Map GM drum notes (36..47) + repeat across octaves for convenient keyboard play
    const map = {
      36: 0, 35: 0, 48: 0, 60: 0, // Kick
      37: 1, 49: 1, 61: 1,        // Rim
      38: 2, 40: 2, 50: 2, 62: 2, // Snare
      39: 3, 51: 3, 63: 3,        // Clap
      42: 4, 44: 4, 54: 4, 66: 4, // Closed Hat
      43: 5, 55: 5, 67: 5,        // Metal Perc
      45: 6, 41: 6, 57: 6, 69: 6, // Low Tom
      46: 7, 58: 7, 70: 7,        // Open Hat
    };
    const voice = map[note] !== undefined ? map[note] : Math.abs(note) % 8;
    this._triggerVoice(voice, vel);
  }

  _triggerVoice(vIdx, vel) {
    const v = Math.max(0.1, Math.min(1, vel));
    switch (vIdx) {
      case 0: // Kick
        this.kick.active = true;
        this.kick.phase = 0;
        this.kick.env = 1.0;
        this.kick.pitchEnv = 1.0;
        this.kick.clickEnv = 1.0;
        this.kick.vel = v;
        break;
      case 1: // Rim
        this.rim.active = true;
        this.rim.p1 = 0; this.rim.p2 = 0;
        this.rim.env = 1.0;
        this.rim.clickEnv = 1.0;
        this.rim.vel = v;
        break;
      case 2: // Snare
        this.snare.active = true;
        this.snare.p1 = 0; this.snare.p2 = 0;
        this.snare.bodyEnv = 1.0;
        this.snare.noiseEnv = 1.0;
        this.snare.vel = v;
        break;
      case 3: // Clap
        this.clap.active = true;
        this.clap.t = 0;
        this.clap.env = 1.0;
        this.clap.vel = v;
        break;
      case 4: // Closed Hat (chokes Open Hat!)
        this.cHat.active = true;
        this.cHat.env = 1.0;
        this.cHat.vel = v;
        if (this.oHat.active) this.oHat.env *= 0.12;
        break;
      case 5: // Metal Perc
        this.perc.active = true;
        this.perc.p1 = 0; this.perc.p2 = 0;
        this.perc.env = 1.0;
        this.perc.vel = v;
        break;
      case 6: // Low Tom
        this.tom.active = true;
        this.tom.phase = 0;
        this.tom.env = 1.0;
        this.tom.pitchEnv = 1.0;
        this.tom.vel = v;
        break;
      case 7: // Open Hat
        this.oHat.active = true;
        this.oHat.env = 1.0;
        this.oHat.vel = v;
        break;
    }
  }

  _advanceSequencerStep() {
    this.seqStep = (this.seqStep + 1) % 16;
    const step = this.seqStep;
    for (let v = 0; v < 8; v++) {
      const vel = this.activePattern[v][step];
      if (vel > 0.01) {
        this._triggerVoice(v, vel);
      }
    }
    const baseStepSamples = (60 / Math.max(40, this.params.bpm) / 4) * this.sr;
    const swingAmt = this.params.swing * 0.45;
    // Even steps are slightly longer, odd steps slightly shorter -> classic MPC/909 swing
    const mult = (step % 2 === 0) ? (1 + swingAmt) : (1 - swingAmt);
    this.seqSamplesUntilNext += baseStepSamples * mult;
  }

  process(_inputs, outputs) {
    const out = outputs[0];
    if (!out || out.length === 0) return true;
    const outL = out[0];
    const outR = out[1] || out[0];
    const len = outL.length;

    const p = this.params;
    const sr = this.sr;
    const invSr = this.invSr;
    const TWO_PI = 6.28318530718;

    const kickBaseFreq = 50 * Math.pow(2, p.kickTune / 12);
    const kickDecCoeff = Math.exp(-4.8 / Math.max(32, p.kickDecay * sr));
    const kickPitchCoeff = Math.exp(-1 / (0.018 * sr));
    const kickClickCoeff = Math.exp(-1 / (0.0028 * sr));

    const snareBaseFreq = 185 * Math.pow(2, p.snareTune / 12);
    const snareBodyCoeff = Math.exp(-1 / (0.042 * sr));
    const snareNoiseCoeff = Math.exp(-1 / ((0.065 + p.snareSnap * 0.14) * sr));

    const cHatCoeff = Math.exp(-4.6 / Math.max(16, (0.025 + p.hatDecay * 0.38) * sr));
    const oHatCoeff = Math.exp(-4.2 / Math.max(32, (0.14 + p.hatDecay * 0.95) * sr));

    const rimCoeff = Math.exp(-1 / (0.018 * sr));
    const tomCoeff = Math.exp(-1 / (0.16 * sr));
    const tomPitchCoeff = Math.exp(-1 / (0.032 * sr));
    const percCoeff = Math.exp(-1 / (0.11 * sr));

    const gateCoeff = 1 - Math.exp(-1 / (sr * 0.004));

    for (let i = 0; i < len; i++) {
      const curFrame = this.frameCounter + i;
      while (this.queueIdx < this.queue.length && this.queue[this.queueIdx].frame <= curFrame) {
        this._dispatchEvent(this.queue[this.queueIdx++]);
      }

      const playing = p.playing >= 0.5;
      if (playing && !this.wasPlaying) {
        this.seqStep = -1;
        this.seqSamplesUntilNext = 0;
      }
      this.wasPlaying = playing;

      if (playing) {
        if (this.seqSamplesUntilNext <= 0) {
          this._advanceSequencerStep();
        }
        this.seqSamplesUntilNext -= 1;
      }

      this.smooth.drive += (p.drive - this.smooth.drive) * 0.004;
      this.gateEnv += (this.gateTarget - this.gateEnv) * gateCoeff;

      let mixL = 0;
      let mixR = 0;

      // 1. KICK (Center)
      if (this.kick.active) {
        const k = this.kick;
        const f = kickBaseFreq + 155 * k.pitchEnv * k.pitchEnv;
        k.phase += TWO_PI * f * invSr;
        if (k.phase >= TWO_PI) k.phase -= TWO_PI;
        const body = Math.sin(k.phase) * k.env;
        const click = Math.sin(k.phase * 3.1) * k.clickEnv * 0.45;
        const ks = Math.tanh((body + click) * 1.45) * k.vel * 0.78;
        mixL += ks;
        mixR += ks;

        k.env *= kickDecCoeff;
        k.pitchEnv *= kickPitchCoeff;
        k.clickEnv *= kickClickCoeff;
        if (k.env < 0.0005) k.active = false;
      }

      // 2. SNARE (Center, crisp wire snap)
      if (this.snare.active) {
        const s = this.snare;
        s.p1 += TWO_PI * snareBaseFreq * (1 + 0.35 * s.bodyEnv) * invSr;
        s.p2 += TWO_PI * (snareBaseFreq * 1.78) * invSr;
        const body = (Math.sin(s.p1) * 0.65 + Math.sin(s.p2) * 0.35) * s.bodyEnv;

        const wn = this._rand();
        s.hpState += (wn - s.hpState) * 0.25;
        const hpNoise = wn - s.hpState;
        const wire = hpNoise * s.noiseEnv * (0.45 + 0.75 * p.snareSnap);

        const ss = Math.tanh((body * 0.75 + wire * 0.9) * 1.2) * s.vel * 0.54;
        mixL += ss * 0.98;
        mixR += ss * 1.02;

        s.bodyEnv *= snareBodyCoeff;
        s.noiseEnv *= snareNoiseCoeff;
        if (s.bodyEnv < 0.0005 && s.noiseEnv < 0.0005) s.active = false;
      }

      // 3. CLAP (Multi-slap resonant noise, slightly wide)
      if (this.clap.active) {
        const c = this.clap;
        const tMs = c.t * 1000;
        let burstEnv = 0;
        if (tMs < 36) {
          const local = (tMs % 11) / 11;
          burstEnv = Math.exp(-local * 5.2);
        } else {
          burstEnv = Math.exp(-(tMs - 36) / 115) * 0.85;
        }
        const wn = this._rand();
        // Simple resonant bandpass around ~1200 Hz
        const f = 2 * Math.sin(Math.PI * 1250 * invSr);
        c.bp2 += f * c.bp1;
        const hp = wn - c.bp2 - 0.38 * c.bp1;
        c.bp1 += f * hp;

        const cs = Math.tanh(c.bp1 * burstEnv * 2.2) * c.vel * 0.48;
        mixL += cs * 1.06;
        mixR += cs * 0.94;

        c.t += invSr;
        if (tMs > 420) c.active = false;
      }

      // 4. HATS (6-osc metallic square cluster + crisp highpass)
      if (this.cHat.active || this.oHat.active) {
        let metal = 0;
        for (let h = 0; h < 6; h++) {
          let ph = this.hatPhases[h] + this.hatFreqs[h] * invSr;
          if (ph >= 1) ph -= 1;
          this.hatPhases[h] = ph;
          metal += ph < 0.5 ? 1 : -1;
        }
        metal = metal * 0.16 + this._rand() * 0.38;

        if (this.cHat.active) {
          const ch = this.cHat;
          ch.hp1 += (metal - ch.hp1) * 0.55;
          const hp = metal - ch.hp1;
          const hs = hp * ch.env * ch.vel * 0.36;
          mixL += hs * 0.84;
          mixR += hs * 1.16;
          ch.env *= cHatCoeff;
          if (ch.env < 0.0008) ch.active = false;
        }

        if (this.oHat.active) {
          const oh = this.oHat;
          oh.hp1 += (metal - oh.hp1) * 0.45;
          const hp = metal - oh.hp1;
          const hs = hp * oh.env * oh.vel * 0.36;
          mixL += hs * 1.14;
          mixR += hs * 0.86;
          oh.env *= oHatCoeff;
          if (oh.env < 0.0008) oh.active = false;
        }
      }

      // 5. RIMSHOT (Woody high-Q dual-tone click, panned slightly left)
      if (this.rim.active) {
        const r = this.rim;
        r.p1 += TWO_PI * 465 * invSr;
        r.p2 += TWO_PI * 1680 * invSr;
        const rs = (Math.sin(r.p1) * 0.55 + Math.sin(r.p2) * 0.45 + this._rand() * r.clickEnv * 0.35) * r.env * r.vel * 0.44;
        mixL += rs * 1.18;
        mixR += rs * 0.82;
        r.env *= rimCoeff;
        r.clickEnv *= kickClickCoeff;
        if (r.env < 0.0008) r.active = false;
      }

      // 6. LOW TOM (Panned slightly right)
      if (this.tom.active) {
        const tm = this.tom;
        const tf = 98 + 85 * tm.pitchEnv;
        tm.phase += TWO_PI * tf * invSr;
        const ts = Math.sin(tm.phase) * tm.env * tm.vel * 0.54;
        mixL += ts * 0.82;
        mixR += ts * 1.18;
        tm.env *= tomCoeff;
        tm.pitchEnv *= tomPitchCoeff;
        if (tm.env < 0.0006) tm.active = false;
      }

      // 7. METAL PERC (FM cowbell / forge anvil ping, panned right)
      if (this.perc.active) {
        const pc = this.perc;
        pc.p1 += TWO_PI * 545 * invSr;
        pc.p2 += TWO_PI * 815 * invSr;
        const ps = Math.tanh((Math.sin(pc.p1 + Math.sin(pc.p2) * 1.6 * pc.env) + Math.sin(pc.p2) * 0.45) * 1.2) * pc.env * pc.vel * 0.38;
        mixL += ps * 0.78;
        mixR += ps * 1.22;
        pc.env *= percCoeff;
        if (pc.env < 0.0006) pc.active = false;
      }

      // Tight studio room slap (adds punch & stereo width)
      const rL = this.roomBufL[this.roomIdxL];
      const rR = this.roomBufR[this.roomIdxR];
      this.roomLpL += (rL - this.roomLpL) * 0.42;
      this.roomLpR += (rR - this.roomLpR) * 0.42;
      this.roomBufL[this.roomIdxL] = mixL + this.roomLpR * 0.28;
      this.roomBufR[this.roomIdxR] = mixR + this.roomLpL * 0.28;
      this.roomIdxL = (this.roomIdxL + 1) % this.roomLenL;
      this.roomIdxR = (this.roomIdxR + 1) % this.roomLenR;

      const dryL = mixL + this.roomLpL * 0.16;
      const dryR = mixR + this.roomLpR * 0.16;

      // Forge analog overdrive bus
      const drvAmt = Math.min(1, this.smooth.drive + this.modWheel * 0.5);
      const drvGain = 1.0 + drvAmt * 2.8;
      const postComp = 1 / (1 + drvAmt * 0.45);
      let sL = Math.tanh(dryL * drvGain) * postComp * this.gateEnv;
      let sR = Math.tanh(dryR * drvGain) * postComp * this.gateEnv;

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
      if (curStep !== this.lastReportedStep) {
        this.lastReportedStep = curStep;
        this.port.postMessage({ type: 'telemetry', activeVoices: 0, currentStep: curStep });
      }
    }

    return true;
  }
}

if (typeof registerProcessor === 'function') {
  registerProcessor('nbt-foundry', NbtFoundryProcessor);
}
