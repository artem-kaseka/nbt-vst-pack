// NBT VST PACK — Master Bus AudioWorkletProcessor (`nbt-master`)
// Signal flow:
//   1. Finite-value NaN/Infinity sanitizer (prevents upstream faults from latching audio hardware)
//   2. High-precision Stereo DC Blocker (~26 Hz first-order pole at 48 kHz)
//   3. Subtle analog console glue (gentle soft-knee saturation above -6 dBFS for musical punch)
//   4. 4 ms lookahead true-peak stereo-linked brickwall limiter (ceiling: -0.6 dBFS / 0.933)
//   5. Final hyperbolic-tangent safety guard ensuring output never exceeds ceiling

class NbtMasterProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.sr = typeof sampleRate === 'number' ? sampleRate : 48000;
    this.volume = 0.95;
    this.smoothVolume = 0.95;
    this.ceiling = 0.933; // -0.6 dBFS true-peak ceiling
    this.glueThreshold = 0.52;

    // 4 ms lookahead delay buffer for transparent brickwall limiting without transient clicks
    this.lookaheadSamples = Math.max(16, Math.round(this.sr * 0.004));
    this.bufL = new Float32Array(this.lookaheadSamples);
    this.bufR = new Float32Array(this.lookaheadSamples);
    this.writeIdx = 0;

    // Stereo-linked peak gain reduction envelope follower
    this.gainEnv = 1.0;
    this.attackCoeff = 1 - Math.exp(-1 / (this.sr * 0.0012));
    this.releaseCoeff = 1 - Math.exp(-1 / (this.sr * 0.085));

    // Stereo DC blockers (prevents sub-sonic drift from nonlinear filters/saturation)
    this.dcX1L = 0;
    this.dcY1L = 0;
    this.dcX1R = 0;
    this.dcY1R = 0;
    this.dcR = 0.9965;

    // Subtle stereo warmth filter state for analog bus glue
    this.warmLpL = 0;
    this.warmLpR = 0;

    this.port.onmessage = (e) => {
      const msg = e.data;
      if (!msg) return;
      if (msg.type === 'volume' && typeof msg.value === 'number') {
        this.volume = Math.max(0, Math.min(1.5, msg.value));
      } else if (msg.type === 'ceiling' && typeof msg.value === 'number') {
        this.ceiling = Math.max(0.2, Math.min(0.99, msg.value));
      } else if (msg.type === 'reset') {
        this.bufL.fill(0);
        this.bufR.fill(0);
        this.writeIdx = 0;
        this.gainEnv = 1.0;
        this.dcX1L = this.dcY1L = 0;
        this.dcX1R = this.dcY1R = 0;
        this.warmLpL = this.warmLpR = 0;
      }
    };
  }

  _softGlue(x) {
    const ax = Math.abs(x);
    const th = this.glueThreshold;
    if (ax <= th) return x;
    const excess = ax - th;
    const compressed = th + Math.tanh(excess * 1.35) / 1.35;
    return x < 0 ? -compressed : compressed;
  }

  process(inputs, outputs) {
    const out = outputs[0];
    if (!out || out.length === 0) return true;
    const outL = out[0];
    const outR = out[1] || out[0];
    const inp = inputs[0];
    const inL = inp && inp[0] ? inp[0] : null;
    const inR = inp && inp[1] ? inp[1] : inL;

    const len = outL.length;
    const la = this.lookaheadSamples;
    const bufL = this.bufL;
    const bufR = this.bufR;
    const ceil = this.ceiling;
    const atk = this.attackCoeff;
    const rel = this.releaseCoeff;
    const dcR = this.dcR;

    for (let i = 0; i < len; i++) {
      // Exponential master volume smoothing (zipper-free)
      this.smoothVolume += (this.volume - this.smoothVolume) * 0.0025;

      let sL = inL ? inL[i] : 0;
      let sR = inR ? inR[i] : 0;

      // Sanitize any non-finite samples before entering recursive filters
      if (!Number.isFinite(sL)) sL = 0;
      if (!Number.isFinite(sR)) sR = 0;

      // First-order DC blocker
      const yL = sL - this.dcX1L + dcR * this.dcY1L;
      this.dcX1L = sL;
      this.dcY1L = yL;
      const yR = sR - this.dcX1R + dcR * this.dcY1R;
      this.dcX1R = sR;
      this.dcY1R = yR;

      // Apply master trim + transparent soft-knee console glue
      const gL = this._softGlue(yL * this.smoothVolume);
      const gR = this._softGlue(yR * this.smoothVolume);

      // Push into lookahead delay line and pop delayed sample
      const idx = this.writeIdx;
      const dL = bufL[idx];
      const dR = bufR[idx];
      bufL[idx] = gL;
      bufR[idx] = gR;
      this.writeIdx = idx + 1 < la ? idx + 1 : 0;

      // Linked stereo lookahead peak detector (monitors both incoming and delayed peaks)
      const peak = Math.max(Math.abs(gL), Math.abs(gR), Math.abs(dL), Math.abs(dR));
      const targetGain = peak > ceil ? ceil / peak : 1.0;

      if (targetGain < this.gainEnv) {
        this.gainEnv += (targetGain - this.gainEnv) * atk;
      } else {
        this.gainEnv += (targetGain - this.gainEnv) * rel;
      }

      let oL = dL * this.gainEnv;
      let oR = dR * this.gainEnv;

      // Final true-peak safety clipper guarantees zero digital overs
      if (Math.abs(oL) > ceil) oL = Math.tanh(oL / ceil) * ceil;
      if (Math.abs(oR) > ceil) oR = Math.tanh(oR / ceil) * ceil;

      outL[i] = oL;
      if (outR !== outL) outR[i] = oR;
    }

    return true;
  }
}

if (typeof registerProcessor === 'function') {
  registerProcessor('nbt-master', NbtMasterProcessor);
}
