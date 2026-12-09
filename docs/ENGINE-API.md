# NBT VST PACK — Audio & DSP Engine API (`ENGINE-API.md`)

> Owned by `worker-dsp` (`src/dsp/**`, `src/engine/**`).
> Consumers: `worker-ui` (`src/ui/**`) and `lead` (`src/main.ts`, `src/demo/**`).

## 1. Quick Start

```ts
import {
  createAudioEngine,
  INSTRUMENTS,
  INSTRUMENT_LIST,
  KeyboardInput,
  MidiInput,
  DEFAULT_DEMO_TIMELINE,
  evaluateDemoAt,
  renderDemoToWav,
} from '@engine/index';

// 1. Create engine host (safe to construct before user gesture)
const engine = createAudioEngine();

// 2. On first user click/keydown, initialize AudioContext & load AudioWorklets
await engine.init();

// 3. Select instrument and play notes
engine.setActiveInstrument('orbital');
engine.noteOn(60, 0.85);
engine.setParam('cutoff', 2400);
engine.noteOff(60);

// 4. Optional: attach computer keyboard & Web MIDI
const keyboard = new KeyboardInput(engine);
keyboard.attach();

const midi = new MidiInput(engine);
await midi.init();
```

---

## 2. Instrument Registry & Metadata

Import `INSTRUMENTS` (record by ID) or `INSTRUMENT_LIST` (ordered array of 8 instruments) from `@engine/index` (or `@engine/registry`).

| Order | `id` (`InstrumentId`) | `name` | `category` | `material` | Polyphony | Mod Wheel Target |
|------:|-----------------------|--------|------------|------------|----------:|------------------|
| 1 | `orbital` | **ORBITAL** | Wavetable Synth | Anodized Titanium | 8 | `morph` |
| 2 | `kiln` | **KILN** | 4-Op FM Synth | Glazed Ceramic & Brass | 8 | `modIndex` |
| 3 | `luthier` | **LUTHIER** | Plucked String | Walnut & Brass | 8 | `brightness` |
| 4 | `mica` | **MICA** | Granular Synth | Frosted Mica Glass | 6 (48 grains) | `spray` |
| 5 | `foundry` | **FOUNDRY** | Drum Machine | Cast Iron & Concrete | 8 drum voices | `drive` |
| 6 | `rosin` | **ROSIN** | Bowed / Modal Synth | Amber Rosin Lacquer | 6 | `bowPressure` |
| 7 | `chorale` | **CHORALE** | Vocal Formant Synth | Cream Bakelite & Brass | 8 | `vowel` |
| 8 | `basalt` | **BASALT** | Mono Acid Bass | Matte Black Basalt | 1 (mono + legato) | `cutoff` |

### `InstrumentSpec` Type

```ts
export type InstrumentId =
  | 'orbital'
  | 'kiln'
  | 'luthier'
  | 'mica'
  | 'foundry'
  | 'rosin'
  | 'chorale'
  | 'basalt';

export type ParamCurve = 'linear' | 'log' | 'exp' | 'step';

export interface ParamSchema {
  id: string;
  label: string;
  min: number;
  max: number;
  default: number;
  curve: ParamCurve;
  unit: string;           // e.g. 'Hz', 's', '%', 'st', 'BPM', ''
  group: string;          // UI section grouping, e.g. 'OSC', 'FILTER', 'ENV', 'SEQ', 'SPACE'
  step?: number;          // For stepped/toggle params (e.g. 1)
  options?: string[];     // Labels for discrete stepped params (e.g. algorithm/body/pattern names)
}

export interface Preset {
  id: string;
  name: string;
  params: Record<string, number>;
}

export interface InstrumentSpec {
  id: InstrumentId;
  name: string;
  subtitle: string;
  category: string;
  material: string;
  accentColor: string;
  polyphony: number;
  isDrumMachine?: boolean;
  hasSequencer?: boolean;
  modWheelTarget: string;
  defaultOctave: number;  // Suggested keyboard base octave (e.g. 3 or 4, 2 for basalt/foundry)
  params: ParamSchema[];
  presets: Preset[];      // 4 presets per instrument (presets[0] is default)
  drumPads?: DrumPadSpec[]; // Present on 'foundry' (8 pads with MIDI note & short label)
}

export interface DrumPadSpec {
  index: number;
  id: string;
  label: string;
  shortLabel: string;
  midiNote: number;
}
```

### Parameter Normalization Helpers (for Knobs & Sliders)

Exported from `@engine/params`:
- `paramToNormalized(schema: ParamSchema, value: number): number` — maps real param value to `0..1` respecting `linear`, `log`, `exp`, `step`.
- `normalizedToParam(schema: ParamSchema, norm: number): number` — maps `0..1` knob position back to real param value.
- `formatParamValue(schema: ParamSchema, value: number): string` — returns clean formatted readout (e.g., `"2.4 kHz"`, `"120 ms"`, `"64%"`, `"E-Piano"`, `"124 BPM"`).

---

## 3. Complete Parameter Schemas by Instrument

### 1. `orbital` — ORBITAL (Wavetable Synth)
| `id` | Label | Range | Default | Curve | Unit | Group |
|------|-------|-------|---------|-------|------|-------|
| `morph` | Morph | 0 – 1 | 0.28 | linear | % | OSC |
| `unison` | Unison | 0 – 1 | 0.45 | linear | % | OSC |
| `lfoRate` | LFO Rate | 0.1 – 12 | 1.4 | log | Hz | OSC |
| `lfoDepth` | LFO Depth | 0 – 1 | 0.22 | linear | % | OSC |
| `cutoff` | Cutoff | 80 – 18000 | 4200 | log | Hz | FILTER |
| `resonance` | Reso | 0 – 0.92 | 0.28 | linear | % | FILTER |
| `filterEnv` | Filt Env | -1 – 1 | 0.48 | linear | % | FILTER |
| `attack` | Attack | 0.002 – 2.5 | 0.008 | log | s | ENV |
| `decay` | Decay | 0.03 – 3.5 | 0.42 | log | s | ENV |
| `sustain` | Sustain | 0 – 1 | 0.55 | linear | % | ENV |
| `release` | Release | 0.03 – 4.0 | 0.55 | log | s | ENV |
| `space` | Space | 0 – 1 | 0.34 | linear | % | SPACE |

Presets: `cosmic-pluck` (Cosmic Pluck), `nebula-pad` (Nebula Pad), `titanium-lead` (Titanium Lead), `sub-orbit` (Sub Orbit).

### 2. `kiln` — KILN (4-Operator FM Synth)
| `id` | Label | Range | Default | Curve | Unit | Group |
|------|-------|-------|---------|-------|------|-------|
| `algorithm` | Algo | 0 – 5 | 0 | step | | FM |
| `ratio` | Ratio | 0.5 – 8 | 2.0 | log | x | FM |
| `modIndex` | Index | 0 – 1 | 0.48 | linear | % | FM |
| `feedback` | Feedback | 0 – 1 | 0.22 | linear | % | FM |
| `modDecay` | Mod Decay | 0.03 – 4.0 | 0.65 | log | s | FM |
| `brightness` | Bright | 0 – 1 | 0.62 | linear | % | TONE |
| `attack` | Attack | 0.001 – 1.5 | 0.004 | log | s | ENV |
| `release` | Release | 0.04 – 4.5 | 0.72 | log | s | ENV |
| `chorus` | Chorus | 0 – 1 | 0.36 | linear | % | SPACE |
| `space` | Space | 0 – 1 | 0.32 | linear | % | SPACE |

Algorithm options: `["Dual Tine", "Bell Fan", "FM Chain", "Organ Stack", "Wood Mallet", "Glass Cross"]`.
Presets: `kiln-rhodes` (Kiln Rhodes), `temple-bell` (Temple Bell), `ceramic-marimba` (Ceramic Marimba), `molten-brass` (Molten Brass).

### 3. `luthier` — LUTHIER (Physical-Model Plucked String)
| `id` | Label | Range | Default | Curve | Unit | Group |
|------|-------|-------|---------|-------|------|-------|
| `pickPos` | Pick Pos | 0.06 – 0.5 | 0.19 | linear | % | STRING |
| `brightness` | Bright | 0 – 1 | 0.66 | linear | % | STRING |
| `decay` | Decay | 0.25 – 8.0 | 2.4 | log | s | STRING |
| `damping` | Damping | 0 – 1 | 0.28 | linear | % | STRING |
| `pluckHardness` | Pluck | 0 – 1 | 0.58 | linear | % | STRING |
| `stiffness` | Tension | 0 – 1 | 0.22 | linear | % | STRING |
| `body` | Body | 0 – 1 | 0.65 | linear | % | BODY |
| `bodySize` | Size | 0.6 – 1.6 | 1.0 | linear | x | BODY |
| `stereoWidth` | Width | 0 – 1 | 0.52 | linear | % | SPACE |
| `space` | Space | 0 – 1 | 0.34 | linear | % | SPACE |

Presets: `walnut-acoustic` (Walnut Acoustic), `concert-harp` (Concert Harp), `nylon-classical` (Nylon Classical), `brass-harpsichord` (Brass Harpsichord).

### 4. `mica` — MICA (Granular Synthesizer)
| `id` | Label | Range | Default | Curve | Unit | Group |
|------|-------|-------|---------|-------|------|-------|
| `source` | Source | 0 – 3 | 0 | step | | BUFFER |
| `position` | Position | 0 – 1 | 0.32 | linear | % | BUFFER |
| `freeze` | Freeze | 0 – 1 | 0 | step | | BUFFER |
| `density` | Density | 4 – 42 | 18 | log | /s | GRAIN |
| `size` | Size | 0.025 – 0.35 | 0.13 | log | s | GRAIN |
| `spray` | Spray | 0 – 1 | 0.36 | linear | % | GRAIN |
| `pitch` | Pitch | -12 – 12 | 0 | linear | st | GRAIN |
| `reverse` | Reverse | 0 – 1 | 0.22 | linear | % | GRAIN |
| `filter` | Tone | 300 – 16000 | 7800 | log | Hz | TONE |
| `space` | Space | 0 – 1 | 0.52 | linear | % | SPACE |

Source options: `["Glass Harmonics", "Bowed Drone", "Pluck Cloud", "Metal Choir"]`.
Presets: `crystalline-cloud` (Crystalline Cloud), `frozen-shimmer` (Frozen Shimmer), `amber-swirl` (Amber Swirl), `reverse-droplets` (Reverse Droplets).

### 5. `foundry` — FOUNDRY (Synthesized Drum Machine)
| `id` | Label | Range | Default | Curve | Unit | Group |
|------|-------|-------|---------|-------|------|-------|
| `playing` | Run | 0 – 1 | 0 | step | | SEQ |
| `bpm` | Tempo | 70 – 180 | 124 | linear | BPM | SEQ |
| `swing` | Swing | 0 – 0.6 | 0.14 | linear | % | SEQ |
| `pattern` | Pattern | 0 – 3 | 0 | step | | SEQ |
| `kickTune` | Kick Tune | -12 – 12 | 0 | linear | st | VOICE |
| `kickDecay` | Kick Decay | 0.08 – 0.9 | 0.36 | log | s | VOICE |
| `snareTune` | Snare Tune | -12 – 12 | 0 | linear | st | VOICE |
| `snareSnap` | Snare Snap | 0 – 1 | 0.68 | linear | % | VOICE |
| `hatDecay` | Hat Decay | 0.03 – 0.55 | 0.12 | log | s | VOICE |
| `drive` | Forge | 0 – 1 | 0.32 | linear | % | MASTER |

Drum pads & MIDI mapping:
- `0` Kick (`BD`, MIDI 36 / C2)
- `1` Rim (`RM`, MIDI 37 / C#2)
- `2` Snare (`SD`, MIDI 38 / D2)
- `3` Clap (`CP`, MIDI 39 / D#2)
- `4` Closed Hat (`CH`, MIDI 42 / F#2)
- `5` Perc (`PC`, MIDI 43 / G2)
- `6` Tom (`TM`, MIDI 45 / A2)
- `7` Open Hat (`OH`, MIDI 46 / A#2)

Pattern options: `["Forge Electro", "Iron Break", "Sub Industrial", "Minimal Pulse"]`.
Presets: `forge-electro` (Forge Electro), `iron-break` (Iron Break), `sub-industrial` (Sub Industrial), `minimal-pulse` (Minimal Pulse).

### 6. `rosin` — ROSIN (Bowed / Modal Synth)
| `id` | Label | Range | Default | Curve | Unit | Group |
|------|-------|-------|---------|-------|------|-------|
| `body` | Body | 0 – 3 | 0 | step | | MODAL |
| `bowPressure` | Pressure | 0 – 1 | 0.58 | linear | % | BOW |
| `bowSpeed` | Bow Speed | 0 – 1 | 0.62 | linear | % | BOW |
| `strike` | Strike | 0 – 1 | 0.18 | linear | % | BOW |
| `brightness` | Bright | 0 – 1 | 0.58 | linear | % | MODAL |
| `decay` | Decay | 0.2 – 6.0 | 1.8 | log | s | MODAL |
| `inharmonicity` | Shimmer | 0 – 1 | 0.14 | linear | % | MODAL |
| `vibrato` | Vibrato | 0 – 1 | 0.28 | linear | % | BOW |
| `attack` | Attack | 0.01 – 2.0 | 0.16 | log | s | ENV |
| `space` | Space | 0 – 1 | 0.42 | linear | % | SPACE |

Body options: `["Cello", "Glass", "Metal Bar", "Bronze Bell"]`.
Presets: `amber-cello` (Amber Cello), `singing-glass` (Singing Glass), `vibe-bar` (Vibe Bar), `cathedral-bell` (Cathedral Bell).

### 7. `chorale` — CHORALE (Vocal Formant Synth)
| `id` | Label | Range | Default | Curve | Unit | Group |
|------|-------|-------|---------|-------|------|-------|
| `vowel` | Vowel | 0 – 4 | 0.15 | linear | | FORMANT |
| `formantShift` | Gender | -12 – 12 | 0 | linear | st | FORMANT |
| `breath` | Breath | 0 – 1 | 0.22 | linear | % | VOICE |
| `brightness` | Air | 0 – 1 | 0.58 | linear | % | VOICE |
| `vibratoRate` | Vib Rate | 2 – 8 | 5.2 | linear | Hz | VOICE |
| `vibratoDepth` | Vib Depth | 0 – 1 | 0.34 | linear | % | VOICE |
| `spread` | Choir | 0 – 1 | 0.64 | linear | % | SPACE |
| `attack` | Attack | 0.02 – 2.5 | 0.26 | log | s | ENV |
| `release` | Release | 0.08 – 4.0 | 0.85 | log | s | ENV |
| `space` | Space | 0 – 1 | 0.48 | linear | % | SPACE |

Vowel landmarks: `0 = A`, `1 = E`, `2 = I`, `3 = O`, `4 = U`.
Presets: `cathedral-aah` (Cathedral Aah), `soprano-ooh` (Soprano Ooh), `baritone-chant` (Baritone Chant), `formant-morph` (Formant Morph).

### 8. `basalt` — BASALT (Mono Acid Bass Synth)
| `id` | Label | Range | Default | Curve | Unit | Group |
|------|-------|-------|---------|-------|------|-------|
| `waveform` | Wave | 0 – 1 | 0.12 | linear | % | OSC |
| `sub` | Sub | 0 – 1 | 0.42 | linear | % | OSC |
| `cutoff` | Cutoff | 60 – 12000 | 680 | log | Hz | FILTER |
| `resonance` | Reso | 0 – 0.96 | 0.68 | linear | % | FILTER |
| `envMod` | Env Mod | 0 – 1 | 0.72 | linear | % | FILTER |
| `envDecay` | Decay | 0.04 – 1.5 | 0.28 | log | s | FILTER |
| `accent` | Accent | 0 – 1 | 0.66 | linear | % | FILTER |
| `glide` | Glide | 0 – 0.35 | 0.055 | linear | s | OSC |
| `drive` | Drive | 0 – 1 | 0.44 | linear | % | MASTER |
| `playing` | Seq Run | 0 – 1 | 0 | step | | SEQ |
| `bpm` | Tempo | 70 – 180 | 124 | linear | BPM | SEQ |
| `pattern` | Pattern | 0 – 3 | 0 | step | | SEQ |

Pattern options: `["Acid 303", "Magma Pulse", "Obsidian Arp", "Sub Roller"]`.
Presets: `acid-squelch` (Acid Squelch), `basalt-sub` (Basalt Sub), `volcanic-drive` (Volcanic Drive), `liquid-glide` (Liquid Glide).

---

## 4. `AudioEngine` Runtime API (`@engine/audioEngine`)

```ts
export interface MeterData {
  peakL: number;            // 0..1+
  peakR: number;            // 0..1+
  rmsL: number;             // 0..1
  rmsR: number;             // 0..1
  activeVoices: number;
  currentStep: number;      // 0..15 for foundry/basalt, -1 otherwise
  waveform: Float32Array;   // Time-domain waveform (-1..1), length 256
  spectrum: Float32Array;   // Normalized magnitudes (0..1), length 128
}

export interface EngineEvents {
  ready: { sampleRate: number };
  instrumentChange: { instrumentId: InstrumentId };
  noteOn: { instrumentId: InstrumentId; note: number; velocity: number };
  noteOff: { instrumentId: InstrumentId; note: number };
  paramChange: { instrumentId: InstrumentId; paramId: string; value: number };
  presetChange: { instrumentId: InstrumentId; presetId: string };
  step: { instrumentId: InstrumentId; step: number };
  pitchBend: { instrumentId: InstrumentId; value: number };
  modWheel: { instrumentId: InstrumentId; value: number };
  midiStatus: { connected: boolean; devices: string[] };
}
```

### Methods on `AudioEngine`
- `init(): Promise<void>` — creates/resumes `AudioContext`, loads all 8 instrument AudioWorklets + master limiter worklet. Safe to call multiple times (idempotent).
- `isReady(): boolean`
- `getContext(): AudioContext | null`
- `getActiveInstrument(): InstrumentId`
- `setActiveInstrument(id: InstrumentId): void` — switches active instrument (stops sounding notes on previous instrument unless `keepTail` is set, focuses analyser on active instrument).
- `noteOn(note: number, velocity?: number, instrumentId?: InstrumentId): void` (`note`: MIDI 0..127, `velocity`: 0..1 default 0.8)
- `noteOff(note: number, instrumentId?: InstrumentId): void`
- `allNotesOff(instrumentId?: InstrumentId): void`
- `getActiveNotes(instrumentId?: InstrumentId): ReadonlySet<number>`
- `setParam(paramId: string, value: number, instrumentId?: InstrumentId): void`
- `getParam(paramId: string, instrumentId?: InstrumentId): number`
- `getAllParams(instrumentId?: InstrumentId): Record<string, number>`
- `loadPreset(presetId: string, instrumentId?: InstrumentId): void`
- `getActivePreset(instrumentId?: InstrumentId): string`
- `setPitchBend(value: number, instrumentId?: InstrumentId): void` (`-1..+1`, ±2 semitones)
- `setModWheel(value: number, instrumentId?: InstrumentId): void` (`0..1`, routed to `spec.modWheelTarget`)
- `setMasterVolume(value: number): void` (`0..1.5`, default `0.95`)
- `setDrumStep(voiceIndex: number, stepIndex: number, velocity: number): void` (edits FOUNDRY step grid live)
- `getDrumPattern(): number[][]` (returns current 8×16 velocity matrix for FOUNDRY UI grid)
- `getMeterData(): MeterData` (allocation-free getter intended for `requestAnimationFrame` at 60 fps)
- `on<K extends keyof EngineEvents>(event: K, handler: (payload: EngineEvents[K]) => void): () => void` (returns unsubscribe fn)
- `dispose(): Promise<void>`

---

## 5. Computer Keyboard (`KeyboardInput`) & Web MIDI (`MidiInput`)

### `KeyboardInput` (`@engine/keyboard`)
- Piano layout:
  - Lower row (`A W S E D F T G Y H U J K O L P ;`): C to E (+1 octave + 4 semitones)
  - `Z` / `X`: Octave down / up (clamped to octaves 1..6; defaults to active instrument's `defaultOctave`)
  - `C` / `V`: Velocity down / up (`0.3` .. `1.0`)
  - `Escape`: Panic (`allNotesOff`)
  - Automatically ignores keypresses when focus is inside `<input>`, `<textarea>`, or `<select>`.
- Methods: `attach()`, `detach()`, `getOctave()`, `setOctave(oct)`, `getVelocity()`, `setVelocity(vel)`, `onStateChange(cb)`.

### `MidiInput` (`@engine/midi`)
- Uses browser Web MIDI API (`navigator.requestMIDIAccess`), gracefully degrades if unavailable/denied.
- Handles Note On, Note Off, Pitch Bend (14-bit), Mod Wheel (CC1), Sustain Pedal (CC64), All Notes Off (CC123).
- Methods: `init(): Promise<{ supported: boolean; devices: string[] }>`, `getDevices(): string[]`, `dispose()`.

---

## 6. Deterministic Demo Timeline & Offline WAV Renderer

### `DEFAULT_DEMO_TIMELINE` & `evaluateDemoAt(timeline, t)` (`@engine/demoTimeline`)
- Tempo: **124 BPM** (1 bar = `1.93548s`, 2 bars = `3.87097s`, 16th note = `0.12097s`).
- Structure (~50.3 s total, 26 bars):
  - **Opening Hook (0:00 – 0:03.87, 2 bars)**: Strong immediate punch — `orbital` + `foundry` energy or punchy `orbital` Cosmic Pluck hook right from beat 1!
  - **8 Instrument Showcases** (2 bars each, hard cuts on the exact downbeat):
    1. `orbital` — Cosmic Pluck (filter & morph sweep)
    2. `kiln` — Kiln Rhodes (lush jazz-neo-soul e-piano chords + bell mod sweep)
    3. `luthier` — Walnut Acoustic (fingerpicked arpeggio + pick position sweep)
    4. `mica` — Crystalline Cloud (shimmering granular chord + spray/reverse sweep)
    5. `foundry` — Forge Electro (16-step beat + kick/snare/forge drive automation)
    6. `rosin` — Amber Cello / Singing Glass (expressive bowed phrase + body/pressure sweep)
    7. `chorale` — Cathedral Aah (lush vocal chord + A→E→I→O→U vowel morph!)
    8. `basalt` — Acid Squelch (driving 303 acid line + cutoff/resonance squelch sweep!)
  - **Quick-Cut Finale Montage** (8 × 1-beat / 2-beat rapid cuts cycling all 8 instruments on the beat!)
  - **End Card** (2 bars): Gallery / pack end card with resonant chord tail.
- `evaluateDemoAt(timeline, t)` returns a `DemoFrameState`:
  ```ts
  export interface DemoFrameState {
    timeSec: number;
    durationSec: number;
    bpm: number;
    beat: number;
    bar: number;
    step16: number;
    segmentIndex: number;
    segment: DemoSegment | null;
    instrumentId: InstrumentId | null; // null on endcard/gallery
    presetId: string | null;
    view: 'instrument' | 'gallery' | 'endcard';
    params: Record<string, number>;    // Exact interpolated params at time t
    activeNotes: number[];             // Exact MIDI notes pressed at time t
    activePads: number[];              // Active FOUNDRY drum pad indices (with 90ms LED hold)
    pitchBend: number;
    modWheel: number;
    segmentProgress: number;           // 0..1 within current segment
  }
  ```

### Offline Audio Rendering (`@engine/offlineRenderer`)
```ts
import { renderDemoToWav, renderInstrumentToWav, downloadWavBlob } from '@engine/offlineRenderer';

// Render full deterministic demo timeline through OfflineAudioContext + SAME AudioWorklets
const { wavBuffer, blob, durationSec, sampleRate, peakDb, rmsDb } = await renderDemoToWav(
  DEFAULT_DEMO_TIMELINE,
  { sampleRate: 48000 }
);

// Trigger browser download (for /?demo=1&render=audio)
downloadWavBlob(blob, 'nbt-vst-pack-demo.wav');
```

- Runs the **exact same `src/dsp/worklets/*.worklet.js`** processors inside `OfflineAudioContext` with sample-accurate pre-scheduled event queues (`frame`-stamped noteOn/noteOff/param/pitchBend/modWheel + 5ms de-click segment gates) into `nbt-master.worklet.js` (DC blocker + lookahead brickwall limiter at -0.5 dBFS).
- Encodes standard 16-bit PCM Stereo WAV (48 kHz default).
