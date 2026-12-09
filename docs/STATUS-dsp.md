# DSP Engine Status (`STATUS-dsp.md`)

**Owner**: `worker-dsp` (thread A)
**Scope**: `src/dsp/**`, `src/engine/**`, `docs/ENGINE-API.md`, `docs/STATUS-dsp.md`
**Status**: **DONE — ALL 8 ENGINES + MASTER LIMITER + OFFLINE RENDERER VERIFIED**

## Summary
- **8 Original AudioWorklet DSP Engines** + **Master Limiter/Glue Worklet**: All 100% synthesized DSP (zero audio samples), anti-aliased, DC-blocked, click-free, gain-staged, and emitted as standalone JS worklet assets in both `vite dev` and `vite build`.
- **Shared Engine API (`src/engine/**`)**: Typed param schemas with `linear`/`log`/`exp`/`step` normalization & formatting, 32 musical presets (4 per instrument), `AudioEngine` real-time host with zero-GC stereo metering & FFT/scope buffers, `KeyboardInput` (A-row/W-E-T-Y-U + Z/X octave + C/V velocity), `MidiInput` (Web MIDI Note On/Off, Velocity, 14-bit Pitch Bend, Mod Wheel CC1, Sustain CC64), `DEFAULT_DEMO_TIMELINE` (46.45 s @ 124 BPM), `evaluateDemoAt(t)`, and `renderDemoToWav()` (`OfflineAudioContext` running the exact same AudioWorklets -> 16-bit 48 kHz Stereo PCM WAV).
- **Zero-error Verification**:
  - `npm run typecheck` (`tsc --noEmit`): **PASS** (0 errors)
  - `npm run build` (`tsc --noEmit && vite build`): **PASS** (all 9 `.worklet-*.js` standalone assets emitted)
  - `node src/dsp/verifyDsp.mjs`: **PASS** (32/32 presets PASS, 8/8 polyphony/mono-legato stress tests PASS, 0 NaNs, DC offset <= 0.0008, 46.45s full demo timeline RMS `-13.9 dBFS`, True-Peak `-0.60 dBFS`, 8.51 MB WAV integrity verified).

## Completed Deliverables
- [x] `docs/ENGINE-API.md` — Full integration contract for `worker-ui` and `lead`
- [x] `src/engine/types.ts` — Core TypeScript interfaces (`InstrumentId`, `ParamSchema`, `Preset`, `MeterData`, `EngineEvents`, `ScheduledWorkletEvent`)
- [x] `src/engine/params.ts` — Curve mapping (`paramToNormalized`, `normalizedToParam`), clamping, `formatParamValue`, MIDI helpers
- [x] `src/engine/registry.ts` — All 8 `InstrumentSpec` definitions, 88 total parameters, 32 musical presets (4 per engine), FOUNDRY 8-pad spec
- [x] `src/engine/audioEngine.ts` — Real-time `AudioEngine` host, worklet preloader, live FOUNDRY pattern state, stereo peak/RMS/waveform/FFT metering, typed event bus
- [x] `src/engine/keyboard.ts` — `KeyboardInput` piano controller (`A..'` keys, `Z/X` octave, `C/V` velocity, `Esc` panic)
- [x] `src/engine/midi.ts` — `MidiInput` Web MIDI controller with hot-plug support, Pitch Bend, Mod Wheel, Sustain Pedal
- [x] `src/engine/demoTimeline.ts` — `DEFAULT_DEMO_TIMELINE` (24 bars @ 124 BPM = 46.45 s) & deterministic `evaluateDemoAt(timeline, t)`
- [x] `src/engine/offlineRenderer.ts` — `OfflineAudioContext` sample-accurate scheduler (`buildScheduleFromTimeline`), `renderDemoToWav`, `renderInstrumentToWav`, `encodeWav16`, `downloadWavBlob`
- [x] `src/engine/index.ts` — Public barrel export
- [x] `src/dsp/worklets/workletUrls.ts` — ESM `new URL(..., import.meta.url).href` worklet URL & processor name registry
- [x] `src/dsp/worklets/orbital.worklet.js` — `nbt-orbital` (8-voice mipmapped wavetable synth, 5-voice stereo unison, ZDF SVF, LFO, FDN space)
- [x] `src/dsp/worklets/kiln.worklet.js` — `nbt-kiln` (8-voice 4-op FM synth, 6 algorithms, anti-hunting Op4 feedback, velocity mod env, stereo chorus + FDN space)
- [x] `src/dsp/worklets/luthier.worklet.js` — `nbt-luthier` (8-voice fractional-delay waveguide plucked string, pick-position comb, stiffness allpass, 4-mode walnut body resonator + room space)
- [x] `src/dsp/worklets/mica.worklet.js` — `nbt-mica` (6-voice / 48-grain stereo granular synth over 4 pitch-anchored mathematically synthesized source buffers, freeze, reverse, spray, FDN space)
- [x] `src/dsp/worklets/foundry.worklet.js` — `nbt-foundry` (8 synthesized drum voices with hat choke group, 16-step sequencer with 4 preset patterns + swing + live editing, forge drive + tight room)
- [x] `src/dsp/worklets/rosin.worklet.js` — `nbt-rosin` (6-voice Helmholtz bow-friction exciter + strike mallet into 8-mode coupled-form modal bank for Cello/Glass/Metal Bar/Bronze Bell, vibrato + hall space)
- [x] `src/dsp/worklets/chorale.worklet.js` — `nbt-chorale` (8-voice PolyBLEP glottal + breath noise into parallel 5-formant A-E-I-O-U morphing SVF bank, gender shift, 3-tap choir ensemble + cathedral space)
- [x] `src/dsp/worklets/basalt.worklet.js` — `nbt-basalt` (monophonic acid bass with legato note stack, PolyBLEP saw/square + sub, 2x-oversampled 4-pole nonlinear transistor ladder filter, 303 accent/glide, overdrive + 16-step acid sequencer)
- [x] `src/dsp/worklets/master.worklet.js` — `nbt-master` (NaN sanitizer, DC blocker, soft-knee console glue, 4 ms lookahead true-peak brickwall limiter @ -0.6 dBFS)
- [x] `src/dsp/verifyDsp.mjs` — Automated Node 48 kHz verification & loudness audit script

## Verified Loudness & Quality Audit (`node src/dsp/verifyDsp.mjs`)

| Engine | Avg RMS (4 presets) | Demo Showcase RMS | Demo Peak | Stereo Ratio | NaNs | Status |
|--------|--------------------:|------------------:|----------:|-------------:|-----:|--------|
| `orbital` | -14.3 dBFS | -17.2 dBFS | -1.6 dBFS | 0.39 | 0 | PASS |
| `kiln` | -11.9 dBFS | -11.2 dBFS | -1.6 dBFS | 0.41 | 0 | PASS |
| `luthier` | -16.0 dBFS | -16.4 dBFS | -2.1 dBFS | 0.12 | 0 | PASS |
| `mica` | -17.0 dBFS | -13.6 dBFS | -1.2 dBFS | 0.63 | 0 | PASS |
| `foundry` | -12.3 dBFS | -10.5 dBFS | -0.6 dBFS | 0.27 | 0 | PASS |
| `rosin` | -19.1 dBFS | -18.8 dBFS | -5.8 dBFS | 0.38 | 0 | PASS |
| `chorale` | -14.2 dBFS | -16.8 dBFS | -4.5 dBFS | 0.31 | 0 | PASS |
| `basalt` | -14.0 dBFS | -12.0 dBFS | -0.6 dBFS | 0.04 | 0 | PASS |
| **Full 46.45s Demo** | — | **-13.9 dBFS** | **-0.60 dBFS** | Stereo | **0** | **PASS** |

## How to Test
1. **Automated DSP & Offline Timeline Audit**: `node src/dsp/verifyDsp.mjs`
2. **TypeScript & Production Bundle Verification**: `npm run typecheck && npm run build`
3. **In-Browser Interactive / Offline Render**:
   - Use `createAudioEngine()` -> `await engine.init()` -> `engine.setActiveInstrument('<id>')` -> play via `KeyboardInput`, `MidiInput`, or `engine.noteOn(60, 0.85)`.
   - For FOUNDRY / BASALT built-in sequencers: `engine.setParam('playing', 1, 'foundry')` (or `'basalt'`).
   - For offline WAV export: `const res = await renderDemoToWav(DEFAULT_DEMO_TIMELINE); downloadWavBlob(res.blob);`
