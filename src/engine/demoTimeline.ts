// NBT VST PACK — Deterministic Musical Demo Timeline & Frame Evaluator
// 124 BPM, 24 bars (~46.45 s), cohesive D-minor showcase of all 8 instruments + rapid-cut montage + endcard.

import { FOUNDRY_DRUM_PADS, getDefaultParams, INSTRUMENTS } from './registry.ts';
import type { InstrumentId } from './types.ts';

export interface DemoNoteEvent {
  note: number;
  velocity: number;
  startBeat: number; // relative to segment start (in beats, 1 bar = 4 beats)
  durationBeats: number;
}

export interface DemoParamAutomation {
  paramId: string;
  points: Array<{ beat: number; value: number }>; // relative to segment start
}

export interface DemoSegment {
  id: string;
  label: string;
  view: 'instrument' | 'gallery' | 'endcard';
  instrumentId: InstrumentId;
  secondaryInstrumentId?: InstrumentId; // optional bell layer on endcard
  presetId: string;
  startBeat: number;
  durationBeats: number;
  startSec: number;
  endSec: number;
  notes: DemoNoteEvent[];
  secondaryNotes?: DemoNoteEvent[];
  automations: DemoParamAutomation[];
  modWheel?: Array<{ beat: number; value: number }>;
  pitchBend?: Array<{ beat: number; value: number }>;
}

export interface DemoTimeline {
  bpm: number;
  beatSec: number;
  totalBeats: number;
  durationSec: number;
  segments: DemoSegment[];
}

export interface DemoFrameState {
  timeSec: number;
  durationSec: number;
  bpm: number;
  beat: number;
  bar: number;
  step16: number;
  segmentIndex: number;
  segment: DemoSegment | null;
  instrumentId: InstrumentId | null;
  presetId: string | null;
  view: 'instrument' | 'gallery' | 'endcard';
  params: Record<string, number>;
  activeNotes: number[];
  activePads: number[];
  pitchBend: number;
  modWheel: number;
  segmentProgress: number;
}

const BPM = 124;
const BEAT_SEC = 60 / BPM;

function interpolateCurve(points: Array<{ beat: number; value: number }>, beat: number): number {
  if (points.length === 0) return 0;
  if (beat <= points[0].beat) return points[0].value;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    if (beat >= a.beat && beat <= b.beat) {
      const span = b.beat - a.beat;
      const t = span > 1e-6 ? (beat - a.beat) / span : 0;
      // Smooth cosine ease for natural knob turns
      const eased = 0.5 - 0.5 * Math.cos(Math.PI * t);
      return a.value + (b.value - a.value) * eased;
    }
  }
  return points[points.length - 1].value;
}

// Helper to build FOUNDRY drum note events for 2 bars (8 beats = 32 sixteenth steps)
function buildFoundryShowcaseNotes(): DemoNoteEvent[] {
  const notes: DemoNoteEvent[] = [];
  const stepBeats = 0.25;
  // MIDI notes: BD=36, RM=37, SD=38, CP=39, CH=42, PC=43, TM=45, OH=46
  const kickSteps  = [0, 4, 7, 8, 10, 12, 15, 16, 20, 23, 24, 26, 28, 30];
  const snareSteps = [4, 12, 15, 20, 28, 30, 31];
  const clapSteps  = [4, 12, 20, 28];
  const rimSteps   = [3, 11, 14, 19, 27];
  const percSteps  = [2, 9, 18, 25, 29];
  const tomSteps   = [13, 14, 29, 30, 31];
  const ohSteps    = [6, 14, 22, 30];

  for (let s = 0; s < 32; s++) {
    const swingOff = s % 2 === 1 ? 0.025 : 0;
    const t = s * stepBeats + swingOff;
    if (kickSteps.includes(s)) notes.push({ note: 36, velocity: s % 4 === 0 ? 1.0 : 0.72, startBeat: t, durationBeats: 0.2 });
    if (snareSteps.includes(s)) notes.push({ note: 38, velocity: s >= 30 ? 0.78 : 0.96, startBeat: t, durationBeats: 0.2 });
    if (clapSteps.includes(s)) notes.push({ note: 39, velocity: 0.76, startBeat: t, durationBeats: 0.2 });
    if (rimSteps.includes(s)) notes.push({ note: 37, velocity: 0.65, startBeat: t, durationBeats: 0.16 });
    if (percSteps.includes(s)) notes.push({ note: 43, velocity: 0.62, startBeat: t, durationBeats: 0.16 });
    if (tomSteps.includes(s)) notes.push({ note: 45, velocity: 0.75, startBeat: t, durationBeats: 0.2 });
    if (ohSteps.includes(s)) {
      notes.push({ note: 46, velocity: 0.82, startBeat: t, durationBeats: 0.22 });
    } else {
      notes.push({ note: 42, velocity: s % 2 === 0 ? 0.82 : 0.42, startBeat: t, durationBeats: 0.12 });
    }
  }
  return notes;
}

function makeSegment(
  partial: Omit<DemoSegment, 'startSec' | 'endSec'>
): DemoSegment {
  return {
    ...partial,
    startSec: partial.startBeat * BEAT_SEC,
    endSec: (partial.startBeat + partial.durationBeats) * BEAT_SEC,
  };
}

function buildDefaultDemoTimeline(): DemoTimeline {
  const segments: DemoSegment[] = [
    // =========================================================================
    // 1. ORBITAL — Bar 0..2 (Strong opening hook right from beat 0!)
    // =========================================================================
    makeSegment({
      id: 'seg-orbital',
      label: 'ORBITAL — Wavetable Synth',
      view: 'instrument',
      instrumentId: 'orbital',
      presetId: 'cosmic-pluck',
      startBeat: 0,
      durationBeats: 8,
      notes: [
        // Punchy syncopated Dm9 chord stabs + rising lead arp
        { note: 50, velocity: 0.95, startBeat: 0.0, durationBeats: 1.75 }, // D3 bass
        { note: 57, velocity: 0.85, startBeat: 0.0, durationBeats: 0.7 },  // A3
        { note: 60, velocity: 0.88, startBeat: 0.0, durationBeats: 0.7 },  // C4
        { note: 64, velocity: 0.92, startBeat: 0.0, durationBeats: 0.7 },  // E4
        { note: 65, velocity: 0.86, startBeat: 0.75, durationBeats: 0.65 }, // F4
        { note: 69, velocity: 0.92, startBeat: 1.5, durationBeats: 0.9 },   // A4
        { note: 72, velocity: 0.9, startBeat: 2.5, durationBeats: 0.65 },   // C5
        { note: 69, velocity: 0.82, startBeat: 3.25, durationBeats: 0.65 }, // A4

        // Bar 2: Bbmaj9 -> Cadd9 lift
        { note: 46, velocity: 0.95, startBeat: 4.0, durationBeats: 1.8 },  // Bb2
        { note: 58, velocity: 0.82, startBeat: 4.0, durationBeats: 1.5 },  // Bb3
        { note: 62, velocity: 0.86, startBeat: 4.0, durationBeats: 1.5 },  // D4
        { note: 65, velocity: 0.88, startBeat: 4.0, durationBeats: 1.5 },  // F4
        { note: 69, velocity: 0.9, startBeat: 4.75, durationBeats: 0.9 },  // A4
        { note: 48, velocity: 0.95, startBeat: 6.0, durationBeats: 1.8 },  // C3
        { note: 60, velocity: 0.85, startBeat: 6.0, durationBeats: 1.7 },  // C4
        { note: 64, velocity: 0.9, startBeat: 6.0, durationBeats: 1.7 },   // E4
        { note: 67, velocity: 0.92, startBeat: 6.5, durationBeats: 1.2 },  // G4
        { note: 74, velocity: 0.95, startBeat: 7.0, durationBeats: 0.9 },  // D5
      ],
      automations: [
        { paramId: 'morph', points: [{ beat: 0, value: 0.16 }, { beat: 4, value: 0.68 }, { beat: 7.8, value: 0.84 }] },
        { paramId: 'cutoff', points: [{ beat: 0, value: 1800 }, { beat: 3.5, value: 8500 }, { beat: 6.5, value: 12500 }, { beat: 8, value: 6400 }] },
        { paramId: 'unison', points: [{ beat: 0, value: 0.35 }, { beat: 8, value: 0.78 }] },
      ],
    }),

    // =========================================================================
    // 2. KILN — Bar 2..4 (Lush FM Electric Piano + Tine Shimmer)
    // =========================================================================
    makeSegment({
      id: 'seg-kiln',
      label: 'KILN — 4-Op FM Synth',
      view: 'instrument',
      instrumentId: 'kiln',
      presetId: 'kiln-rhodes',
      startBeat: 8,
      durationBeats: 8,
      notes: [
        // Dm9 lush voiced roll
        { note: 50, velocity: 0.82, startBeat: 0.0, durationBeats: 3.6 },
        { note: 57, velocity: 0.74, startBeat: 0.06, durationBeats: 3.5 },
        { note: 60, velocity: 0.78, startBeat: 0.12, durationBeats: 3.4 },
        { note: 64, velocity: 0.86, startBeat: 0.18, durationBeats: 3.3 },
        { note: 69, velocity: 0.9, startBeat: 1.5, durationBeats: 1.1 },
        { note: 67, velocity: 0.82, startBeat: 2.75, durationBeats: 0.9 },

        // Gm9 -> A7#5 neo-soul turnaround
        { note: 55, velocity: 0.84, startBeat: 4.0, durationBeats: 1.9 },
        { note: 58, velocity: 0.76, startBeat: 4.05, durationBeats: 1.85 },
        { note: 62, velocity: 0.82, startBeat: 4.1, durationBeats: 1.8 },
        { note: 65, velocity: 0.88, startBeat: 4.15, durationBeats: 1.75 },
        { note: 57, velocity: 0.86, startBeat: 6.0, durationBeats: 1.85 },
        { note: 61, velocity: 0.78, startBeat: 6.05, durationBeats: 1.8 },
        { note: 65, velocity: 0.84, startBeat: 6.1, durationBeats: 1.75 },
        { note: 72, velocity: 0.92, startBeat: 6.75, durationBeats: 1.15 },
      ],
      automations: [
        { paramId: 'modIndex', points: [{ beat: 0, value: 0.36 }, { beat: 4, value: 0.68 }, { beat: 8, value: 0.52 }] },
        { paramId: 'chorus', points: [{ beat: 0, value: 0.3 }, { beat: 8, value: 0.72 }] },
        { paramId: 'brightness', points: [{ beat: 0, value: 0.54 }, { beat: 6, value: 0.85 }] },
      ],
    }),

    // =========================================================================
    // 3. LUTHIER — Bar 4..6 (Fingerpicked Walnut Acoustic Arpeggio)
    // =========================================================================
    makeSegment({
      id: 'seg-luthier',
      label: 'LUTHIER — Plucked String',
      view: 'instrument',
      instrumentId: 'luthier',
      presetId: 'walnut-acoustic',
      startBeat: 16,
      durationBeats: 8,
      notes: [
        // Intricate acoustic fingerstyle D minor -> F major -> C major -> Am
        { note: 50, velocity: 0.92, startBeat: 0.0, durationBeats: 1.9 },
        { note: 57, velocity: 0.76, startBeat: 0.5, durationBeats: 1.4 },
        { note: 62, velocity: 0.84, startBeat: 1.0, durationBeats: 1.2 },
        { note: 65, velocity: 0.88, startBeat: 1.5, durationBeats: 1.1 },
        { note: 69, velocity: 0.94, startBeat: 2.0, durationBeats: 1.8 },
        { note: 65, velocity: 0.78, startBeat: 2.5, durationBeats: 1.1 },
        { note: 64, velocity: 0.82, startBeat: 3.0, durationBeats: 0.9 },
        { note: 62, velocity: 0.76, startBeat: 3.5, durationBeats: 0.8 },

        { note: 46, velocity: 0.92, startBeat: 4.0, durationBeats: 1.9 },
        { note: 53, velocity: 0.78, startBeat: 4.5, durationBeats: 1.3 },
        { note: 58, velocity: 0.84, startBeat: 5.0, durationBeats: 1.2 },
        { note: 62, velocity: 0.88, startBeat: 5.5, durationBeats: 1.0 },
        { note: 48, velocity: 0.94, startBeat: 6.0, durationBeats: 1.9 },
        { note: 55, velocity: 0.8, startBeat: 6.5, durationBeats: 1.3 },
        { note: 60, velocity: 0.88, startBeat: 7.0, durationBeats: 0.95 },
        { note: 64, velocity: 0.92, startBeat: 7.5, durationBeats: 0.5 },
      ],
      automations: [
        { paramId: 'pickPos', points: [{ beat: 0, value: 0.36 }, { beat: 4, value: 0.14 }, { beat: 8, value: 0.09 }] },
        { paramId: 'brightness', points: [{ beat: 0, value: 0.54 }, { beat: 8, value: 0.86 }] },
        { paramId: 'body', points: [{ beat: 0, value: 0.75 }, { beat: 8, value: 0.52 }] },
      ],
    }),

    // =========================================================================
    // 4. MICA — Bar 6..8 (Crystalline Granular Cloud over Synthesized Buffer)
    // =========================================================================
    makeSegment({
      id: 'seg-mica',
      label: 'MICA — Granular Synth',
      view: 'instrument',
      instrumentId: 'mica',
      presetId: 'crystalline-cloud',
      startBeat: 24,
      durationBeats: 8,
      notes: [
        // Shimmering Dm11 -> Fmaj9 granular cloud
        { note: 50, velocity: 0.86, startBeat: 0.0, durationBeats: 3.9 },
        { note: 57, velocity: 0.82, startBeat: 0.0, durationBeats: 3.9 },
        { note: 64, velocity: 0.88, startBeat: 0.25, durationBeats: 3.65 },
        { note: 69, velocity: 0.85, startBeat: 0.75, durationBeats: 3.15 },

        { note: 53, velocity: 0.88, startBeat: 4.0, durationBeats: 3.9 },
        { note: 60, velocity: 0.84, startBeat: 4.0, durationBeats: 3.9 },
        { note: 64, velocity: 0.9, startBeat: 4.25, durationBeats: 3.65 },
        { note: 72, velocity: 0.88, startBeat: 5.0, durationBeats: 2.9 },
      ],
      automations: [
        { paramId: 'position', points: [{ beat: 0, value: 0.15 }, { beat: 8, value: 0.85 }] },
        { paramId: 'spray', points: [{ beat: 0, value: 0.22 }, { beat: 4, value: 0.72 }, { beat: 8, value: 0.48 }] },
        { paramId: 'reverse', points: [{ beat: 0, value: 0.1 }, { beat: 5, value: 0.78 }, { beat: 8, value: 0.35 }] },
        { paramId: 'density', points: [{ beat: 0, value: 14 }, { beat: 6, value: 34 }] },
      ],
    }),

    // =========================================================================
    // 5. FOUNDRY — Bar 8..10 (Synthesized 8-Voice Drum Machine + Fill)
    // =========================================================================
    makeSegment({
      id: 'seg-foundry',
      label: 'FOUNDRY — Drum Machine',
      view: 'instrument',
      instrumentId: 'foundry',
      presetId: 'forge-electro',
      startBeat: 32,
      durationBeats: 8,
      notes: buildFoundryShowcaseNotes(),
      automations: [
        { paramId: 'drive', points: [{ beat: 0, value: 0.25 }, { beat: 6, value: 0.78 }, { beat: 8, value: 0.55 }] },
        { paramId: 'hatDecay', points: [{ beat: 0, value: 0.08 }, { beat: 4, value: 0.24 }, { beat: 8, value: 0.12 }] },
        { paramId: 'kickTune', points: [{ beat: 0, value: 0 }, { beat: 4, value: -3 }, { beat: 8, value: 1 }] },
      ],
    }),

    // =========================================================================
    // 6. ROSIN — Bar 10..12 (Expressive Bowed Cello / Modal Resonance)
    // =========================================================================
    makeSegment({
      id: 'seg-rosin',
      label: 'ROSIN — Bowed / Modal Synth',
      view: 'instrument',
      instrumentId: 'rosin',
      presetId: 'amber-cello',
      startBeat: 40,
      durationBeats: 8,
      notes: [
        // Deep cello drone + singing lyrical bowed melody
        { note: 38, velocity: 0.85, startBeat: 0.0, durationBeats: 7.8 }, // D2 drone
        { note: 50, velocity: 0.86, startBeat: 0.0, durationBeats: 1.9 }, // D3
        { note: 57, velocity: 0.9, startBeat: 1.9, durationBeats: 1.9 },  // A3
        { note: 60, velocity: 0.92, startBeat: 3.8, durationBeats: 1.2 }, // C4
        { note: 62, velocity: 0.95, startBeat: 5.0, durationBeats: 1.5 }, // D4
        { note: 65, velocity: 0.94, startBeat: 6.5, durationBeats: 1.4 }, // F4
      ],
      automations: [
        { paramId: 'bowPressure', points: [{ beat: 0, value: 0.44 }, { beat: 4, value: 0.84 }, { beat: 8, value: 0.62 }] },
        { paramId: 'brightness', points: [{ beat: 0, value: 0.42 }, { beat: 6, value: 0.86 }] },
        { paramId: 'vibrato', points: [{ beat: 0, value: 0.2 }, { beat: 5, value: 0.65 }] },
      ],
    }),

    // =========================================================================
    // 7. CHORALE — Bar 12..14 (Celestial Vocal Formant Choir A->E->I->O->U)
    // =========================================================================
    makeSegment({
      id: 'seg-chorale',
      label: 'CHORALE — Vocal Formant Synth',
      view: 'instrument',
      instrumentId: 'chorale',
      presetId: 'cathedral-aah',
      startBeat: 48,
      durationBeats: 8,
      notes: [
        // Dm -> Bb -> C -> Dm choir progression
        { note: 50, velocity: 0.86, startBeat: 0.0, durationBeats: 3.9 },
        { note: 57, velocity: 0.82, startBeat: 0.0, durationBeats: 3.9 },
        { note: 65, velocity: 0.88, startBeat: 0.0, durationBeats: 3.9 },

        { note: 46, velocity: 0.86, startBeat: 4.0, durationBeats: 1.95 },
        { note: 58, velocity: 0.84, startBeat: 4.0, durationBeats: 1.95 },
        { note: 62, velocity: 0.88, startBeat: 4.0, durationBeats: 1.95 },

        { note: 48, velocity: 0.88, startBeat: 6.0, durationBeats: 1.95 },
        { note: 60, velocity: 0.86, startBeat: 6.0, durationBeats: 1.95 },
        { note: 64, velocity: 0.9, startBeat: 6.0, durationBeats: 1.95 },
      ],
      automations: [
        { paramId: 'vowel', points: [{ beat: 0, value: 0.0 }, { beat: 2.0, value: 1.1 }, { beat: 4.0, value: 2.1 }, { beat: 6.0, value: 3.2 }, { beat: 8.0, value: 3.9 }] },
        { paramId: 'formantShift', points: [{ beat: 0, value: -2 }, { beat: 4, value: 3 }, { beat: 8, value: 1 }] },
        { paramId: 'spread', points: [{ beat: 0, value: 0.55 }, { beat: 8, value: 0.9 }] },
      ],
    }),

    // =========================================================================
    // 8. BASALT — Bar 14..16 (303 Mono Acid Ladder Bass with Slides & Accents)
    // =========================================================================
    makeSegment({
      id: 'seg-basalt',
      label: 'BASALT — Mono Acid Bass',
      view: 'instrument',
      instrumentId: 'basalt',
      presetId: 'acid-squelch',
      startBeat: 56,
      durationBeats: 8,
      notes: [
        // 16th-note acid bassline in D minor (velocity > 0.82 = accent; overlapping = slide!)
        { note: 38, velocity: 0.96, startBeat: 0.0, durationBeats: 0.22 },
        { note: 38, velocity: 0.65, startBeat: 0.25, durationBeats: 0.3 }, // overlaps -> slide!
        { note: 50, velocity: 0.96, startBeat: 0.5, durationBeats: 0.22 },
        { note: 38, velocity: 0.65, startBeat: 0.75, durationBeats: 0.2 },
        { note: 41, velocity: 0.72, startBeat: 1.0, durationBeats: 0.3 },  // slide
        { note: 45, velocity: 0.96, startBeat: 1.25, durationBeats: 0.22 },
        { note: 38, velocity: 0.65, startBeat: 1.5, durationBeats: 0.22 },
        { note: 48, velocity: 0.94, startBeat: 2.0, durationBeats: 0.3 },  // slide
        { note: 50, velocity: 0.96, startBeat: 2.25, durationBeats: 0.24 },
        { note: 45, velocity: 0.72, startBeat: 2.5, durationBeats: 0.2 },
        { note: 38, velocity: 0.96, startBeat: 2.75, durationBeats: 0.22 },
        { note: 43, velocity: 0.74, startBeat: 3.0, durationBeats: 0.3 },  // slide
        { note: 45, velocity: 0.95, startBeat: 3.25, durationBeats: 0.22 },
        { note: 41, velocity: 0.7, startBeat: 3.5, durationBeats: 0.22 },
        { note: 36, velocity: 0.95, startBeat: 3.75, durationBeats: 0.22 },

        // Bar 2: Higher acid energy!
        { note: 38, velocity: 0.98, startBeat: 4.0, durationBeats: 0.22 },
        { note: 50, velocity: 0.96, startBeat: 4.25, durationBeats: 0.32 }, // slide
        { note: 53, velocity: 0.98, startBeat: 4.5, durationBeats: 0.24 },
        { note: 38, velocity: 0.68, startBeat: 4.75, durationBeats: 0.2 },
        { note: 45, velocity: 0.95, startBeat: 5.0, durationBeats: 0.3 },
        { note: 48, velocity: 0.96, startBeat: 5.25, durationBeats: 0.24 },
        { note: 38, velocity: 0.68, startBeat: 5.5, durationBeats: 0.22 },
        { note: 50, velocity: 0.98, startBeat: 6.0, durationBeats: 0.32 },
        { note: 57, velocity: 0.98, startBeat: 6.25, durationBeats: 0.25 },
        { note: 53, velocity: 0.88, startBeat: 6.5, durationBeats: 0.22 },
        { note: 50, velocity: 0.94, startBeat: 6.75, durationBeats: 0.22 },
        { note: 45, velocity: 0.85, startBeat: 7.0, durationBeats: 0.3 },
        { note: 41, velocity: 0.92, startBeat: 7.25, durationBeats: 0.22 },
        { note: 38, velocity: 0.96, startBeat: 7.5, durationBeats: 0.45 },
      ],
      automations: [
        { paramId: 'cutoff', points: [{ beat: 0, value: 360 }, { beat: 4, value: 1850 }, { beat: 7.5, value: 3200 }] },
        { paramId: 'resonance', points: [{ beat: 0, value: 0.62 }, { beat: 5, value: 0.88 }, { beat: 8, value: 0.78 }] },
        { paramId: 'drive', points: [{ beat: 0, value: 0.38 }, { beat: 7, value: 0.82 }] },
      ],
    }),

    // =========================================================================
    // 9. QUICK-CUT MONTAGE — Bar 16..20 (8 x 2-beat cuts on the beat!)
    // =========================================================================
    makeSegment({
      id: 'montage-1-orbital',
      label: 'ORBITAL',
      view: 'instrument',
      instrumentId: 'orbital',
      presetId: 'titanium-lead',
      startBeat: 64,
      durationBeats: 2,
      notes: [
        { note: 62, velocity: 0.94, startBeat: 0.0, durationBeats: 0.45 },
        { note: 65, velocity: 0.92, startBeat: 0.5, durationBeats: 0.45 },
        { note: 69, velocity: 0.95, startBeat: 1.0, durationBeats: 0.9 },
      ],
      automations: [{ paramId: 'morph', points: [{ beat: 0, value: 0.4 }, { beat: 2, value: 0.85 }] }],
    }),
    makeSegment({
      id: 'montage-2-foundry',
      label: 'FOUNDRY',
      view: 'instrument',
      instrumentId: 'foundry',
      presetId: 'iron-break',
      startBeat: 66,
      durationBeats: 2,
      notes: [
        { note: 36, velocity: 1.0, startBeat: 0.0, durationBeats: 0.2 },
        { note: 42, velocity: 0.8, startBeat: 0.0, durationBeats: 0.15 },
        { note: 42, velocity: 0.65, startBeat: 0.5, durationBeats: 0.15 },
        { note: 38, velocity: 0.98, startBeat: 1.0, durationBeats: 0.2 },
        { note: 39, velocity: 0.8, startBeat: 1.0, durationBeats: 0.2 },
        { note: 46, velocity: 0.85, startBeat: 1.5, durationBeats: 0.35 },
      ],
      automations: [{ paramId: 'drive', points: [{ beat: 0, value: 0.45 }, { beat: 2, value: 0.72 }] }],
    }),
    makeSegment({
      id: 'montage-3-kiln',
      label: 'KILN',
      view: 'instrument',
      instrumentId: 'kiln',
      presetId: 'temple-bell',
      startBeat: 68,
      durationBeats: 2,
      notes: [
        { note: 69, velocity: 0.9, startBeat: 0.0, durationBeats: 1.9 },
        { note: 74, velocity: 0.88, startBeat: 0.5, durationBeats: 1.4 },
        { note: 77, velocity: 0.92, startBeat: 1.0, durationBeats: 0.95 },
      ],
      automations: [{ paramId: 'modIndex', points: [{ beat: 0, value: 0.5 }, { beat: 2, value: 0.78 }] }],
    }),
    makeSegment({
      id: 'montage-4-basalt',
      label: 'BASALT',
      view: 'instrument',
      instrumentId: 'basalt',
      presetId: 'volcanic-drive',
      startBeat: 70,
      durationBeats: 2,
      notes: [
        { note: 38, velocity: 0.96, startBeat: 0.0, durationBeats: 0.3 },
        { note: 50, velocity: 0.98, startBeat: 0.25, durationBeats: 0.25 },
        { note: 45, velocity: 0.9, startBeat: 0.5, durationBeats: 0.45 },
        { note: 53, velocity: 0.98, startBeat: 1.0, durationBeats: 0.45 },
        { note: 50, velocity: 0.94, startBeat: 1.5, durationBeats: 0.45 },
      ],
      automations: [{ paramId: 'cutoff', points: [{ beat: 0, value: 900 }, { beat: 2, value: 3600 }] }],
    }),
    makeSegment({
      id: 'montage-5-luthier',
      label: 'LUTHIER',
      view: 'instrument',
      instrumentId: 'luthier',
      presetId: 'concert-harp',
      startBeat: 72,
      durationBeats: 2,
      notes: [
        { note: 50, velocity: 0.9, startBeat: 0.0, durationBeats: 1.8 },
        { note: 57, velocity: 0.86, startBeat: 0.25, durationBeats: 1.6 },
        { note: 62, velocity: 0.88, startBeat: 0.5, durationBeats: 1.4 },
        { note: 65, velocity: 0.9, startBeat: 0.75, durationBeats: 1.2 },
        { note: 69, velocity: 0.92, startBeat: 1.0, durationBeats: 0.95 },
        { note: 74, velocity: 0.94, startBeat: 1.25, durationBeats: 0.7 },
      ],
      automations: [],
    }),
    makeSegment({
      id: 'montage-6-rosin',
      label: 'ROSIN',
      view: 'instrument',
      instrumentId: 'rosin',
      presetId: 'singing-glass',
      startBeat: 74,
      durationBeats: 2,
      notes: [
        { note: 62, velocity: 0.9, startBeat: 0.0, durationBeats: 1.9 },
        { note: 69, velocity: 0.92, startBeat: 0.0, durationBeats: 1.9 },
        { note: 76, velocity: 0.88, startBeat: 0.75, durationBeats: 1.2 },
      ],
      automations: [{ paramId: 'bowPressure', points: [{ beat: 0, value: 0.45 }, { beat: 2, value: 0.82 }] }],
    }),
    makeSegment({
      id: 'montage-7-mica',
      label: 'MICA',
      view: 'instrument',
      instrumentId: 'mica',
      presetId: 'reverse-droplets',
      startBeat: 76,
      durationBeats: 2,
      notes: [
        { note: 57, velocity: 0.88, startBeat: 0.0, durationBeats: 1.9 },
        { note: 64, velocity: 0.9, startBeat: 0.0, durationBeats: 1.9 },
        { note: 72, velocity: 0.92, startBeat: 0.5, durationBeats: 1.4 },
      ],
      automations: [{ paramId: 'position', points: [{ beat: 0, value: 0.2 }, { beat: 2, value: 0.8 }] }],
    }),
    makeSegment({
      id: 'montage-8-chorale',
      label: 'CHORALE',
      view: 'instrument',
      instrumentId: 'chorale',
      presetId: 'formant-morph',
      startBeat: 78,
      durationBeats: 2,
      notes: [
        { note: 50, velocity: 0.9, startBeat: 0.0, durationBeats: 1.9 },
        { note: 57, velocity: 0.88, startBeat: 0.0, durationBeats: 1.9 },
        { note: 62, velocity: 0.9, startBeat: 0.0, durationBeats: 1.9 },
        { note: 69, velocity: 0.92, startBeat: 0.0, durationBeats: 1.9 },
      ],
      automations: [{ paramId: 'vowel', points: [{ beat: 0, value: 0.2 }, { beat: 2, value: 2.4 }] }],
    }),

    // =========================================================================
    // 10. HYPER-CUT FLASH — Bar 20..22 (8 x 1-beat hits cycling all 8!)
    // =========================================================================
    makeSegment({
      id: 'flash-1-orbital', label: 'ORBITAL', view: 'instrument', instrumentId: 'orbital', presetId: 'cosmic-pluck',
      startBeat: 80, durationBeats: 1,
      notes: [{ note: 62, velocity: 0.95, startBeat: 0, durationBeats: 0.85 }, { note: 69, velocity: 0.92, startBeat: 0, durationBeats: 0.85 }],
      automations: [],
    }),
    makeSegment({
      id: 'flash-2-kiln', label: 'KILN', view: 'instrument', instrumentId: 'kiln', presetId: 'ceramic-marimba',
      startBeat: 81, durationBeats: 1,
      notes: [{ note: 65, velocity: 0.95, startBeat: 0, durationBeats: 0.5 }, { note: 72, velocity: 0.92, startBeat: 0.5, durationBeats: 0.45 }],
      automations: [],
    }),
    makeSegment({
      id: 'flash-3-luthier', label: 'LUTHIER', view: 'instrument', instrumentId: 'luthier', presetId: 'brass-harpsichord',
      startBeat: 82, durationBeats: 1,
      notes: [{ note: 64, velocity: 0.95, startBeat: 0, durationBeats: 0.5 }, { note: 69, velocity: 0.95, startBeat: 0.5, durationBeats: 0.45 }],
      automations: [],
    }),
    makeSegment({
      id: 'flash-4-mica', label: 'MICA', view: 'instrument', instrumentId: 'mica', presetId: 'frozen-shimmer',
      startBeat: 83, durationBeats: 1,
      notes: [{ note: 60, velocity: 0.9, startBeat: 0, durationBeats: 0.9 }, { note: 67, velocity: 0.9, startBeat: 0, durationBeats: 0.9 }],
      automations: [],
    }),
    makeSegment({
      id: 'flash-5-foundry', label: 'FOUNDRY', view: 'instrument', instrumentId: 'foundry', presetId: 'sub-industrial',
      startBeat: 84, durationBeats: 1,
      notes: [
        { note: 36, velocity: 1.0, startBeat: 0, durationBeats: 0.25 },
        { note: 38, velocity: 0.98, startBeat: 0.5, durationBeats: 0.25 },
        { note: 46, velocity: 0.85, startBeat: 0.75, durationBeats: 0.22 },
      ],
      automations: [],
    }),
    makeSegment({
      id: 'flash-6-rosin', label: 'ROSIN', view: 'instrument', instrumentId: 'rosin', presetId: 'vibe-bar',
      startBeat: 85, durationBeats: 1,
      notes: [{ note: 69, velocity: 0.95, startBeat: 0, durationBeats: 0.9 }, { note: 74, velocity: 0.92, startBeat: 0.25, durationBeats: 0.7 }],
      automations: [],
    }),
    makeSegment({
      id: 'flash-7-chorale', label: 'CHORALE', view: 'instrument', instrumentId: 'chorale', presetId: 'soprano-ooh',
      startBeat: 86, durationBeats: 1,
      notes: [{ note: 62, velocity: 0.92, startBeat: 0, durationBeats: 0.9 }, { note: 69, velocity: 0.92, startBeat: 0, durationBeats: 0.9 }],
      automations: [],
    }),
    makeSegment({
      id: 'flash-8-basalt', label: 'BASALT', view: 'instrument', instrumentId: 'basalt', presetId: 'acid-squelch',
      startBeat: 87, durationBeats: 1,
      notes: [
        { note: 38, velocity: 0.98, startBeat: 0, durationBeats: 0.3 },
        { note: 50, velocity: 0.98, startBeat: 0.25, durationBeats: 0.3 },
        { note: 57, velocity: 0.98, startBeat: 0.5, durationBeats: 0.45 },
      ],
      automations: [{ paramId: 'cutoff', points: [{ beat: 0, value: 1400 }, { beat: 1, value: 4500 }] }],
    }),

    // =========================================================================
    // 11. END CARD — Bar 22..24 (Pack Gallery / Finale Resonant Resolution)
    // =========================================================================
    makeSegment({
      id: 'seg-endcard',
      label: 'NBT VST PACK — 8 Real DSP Instruments',
      view: 'endcard',
      instrumentId: 'orbital',
      secondaryInstrumentId: 'kiln',
      presetId: 'nebula-pad',
      startBeat: 88,
      durationBeats: 8,
      notes: [
        // Majestic Dm9 resolving pad
        { note: 38, velocity: 0.9, startBeat: 0.0, durationBeats: 5.5 },
        { note: 50, velocity: 0.85, startBeat: 0.0, durationBeats: 5.5 },
        { note: 57, velocity: 0.84, startBeat: 0.0, durationBeats: 5.5 },
        { note: 64, velocity: 0.88, startBeat: 0.0, durationBeats: 5.5 },
        { note: 69, velocity: 0.9, startBeat: 0.0, durationBeats: 5.5 },
      ],
      secondaryNotes: [
        // Shimmering KILN temple bell harmonic finale
        { note: 74, velocity: 0.82, startBeat: 0.0, durationBeats: 4.0 },
        { note: 81, velocity: 0.72, startBeat: 0.5, durationBeats: 3.5 },
      ],
      automations: [
        { paramId: 'cutoff', points: [{ beat: 0, value: 6200 }, { beat: 4, value: 2400 }, { beat: 8, value: 900 }] },
        { paramId: 'space', points: [{ beat: 0, value: 0.68 }, { beat: 8, value: 0.82 }] },
      ],
    }),
  ];

  const totalBeats = 96; // 24 bars at 124 BPM = 46.4516 s
  return {
    bpm: BPM,
    beatSec: BEAT_SEC,
    totalBeats,
    durationSec: totalBeats * BEAT_SEC,
    segments,
  };
}

export const DEFAULT_DEMO_TIMELINE: DemoTimeline = buildDefaultDemoTimeline();

/** Deterministically evaluate the exact UI + audio state of a DemoTimeline at time `t` (seconds). */
export function evaluateDemoAt(timeline: DemoTimeline, timeSec: number): DemoFrameState {
  const t = Math.max(0, Math.min(timeline.durationSec, timeSec));
  const beat = t / timeline.beatSec;
  const bar = Math.floor(beat / 4);
  const step16 = Math.floor(beat * 4) % 16;

  let segmentIndex = timeline.segments.findIndex((s) => t >= s.startSec && t < s.endSec);
  if (segmentIndex < 0) {
    segmentIndex = timeline.segments.length - 1;
  }
  const seg = timeline.segments[segmentIndex] ?? null;

  if (!seg) {
    return {
      timeSec: t,
      durationSec: timeline.durationSec,
      bpm: timeline.bpm,
      beat,
      bar,
      step16,
      segmentIndex: -1,
      segment: null,
      instrumentId: null,
      presetId: null,
      view: 'endcard',
      params: {},
      activeNotes: [],
      activePads: [],
      pitchBend: 0,
      modWheel: 0,
      segmentProgress: 1,
    };
  }

  const localBeat = Math.max(0, beat - seg.startBeat);
  const segmentProgress = Math.max(0, Math.min(1, localBeat / Math.max(1e-6, seg.durationBeats)));

  // Start from instrument preset params, then overlay evaluated automations
  const spec = INSTRUMENTS[seg.instrumentId];
  const preset = spec.presets.find((p) => p.id === seg.presetId) ?? spec.presets[0];
  const params: Record<string, number> = {
    ...getDefaultParams(seg.instrumentId),
    ...(preset ? preset.params : {}),
  };
  for (const auto of seg.automations) {
    params[auto.paramId] = interpolateCurve(auto.points, localBeat);
  }

  // Active notes at this exact timestamp
  const activeNotes: number[] = [];
  const activePadsSet = new Set<number>();
  const padHoldBeats = 0.22; // ~105ms LED glow on drum pad triggers

  for (const n of seg.notes) {
    if (localBeat >= n.startBeat && localBeat < n.startBeat + n.durationBeats) {
      if (!activeNotes.includes(n.note)) activeNotes.push(n.note);
    }
    if (seg.instrumentId === 'foundry') {
      if (localBeat >= n.startBeat && localBeat < n.startBeat + padHoldBeats) {
        const pad = FOUNDRY_DRUM_PADS.find((p) => p.midiNote === n.note);
        if (pad) activePadsSet.add(pad.index);
      }
    }
  }

  const pitchBend = seg.pitchBend ? interpolateCurve(seg.pitchBend, localBeat) : 0;
  const modWheel = seg.modWheel ? interpolateCurve(seg.modWheel, localBeat) : 0;

  return {
    timeSec: t,
    durationSec: timeline.durationSec,
    bpm: timeline.bpm,
    beat,
    bar,
    step16,
    segmentIndex,
    segment: seg,
    instrumentId: seg.view === 'endcard' ? null : seg.instrumentId,
    presetId: seg.presetId,
    view: seg.view,
    params,
    activeNotes,
    activePads: Array.from(activePadsSet).sort((a, b) => a - b),
    pitchBend,
    modWheel,
    segmentProgress,
  };
}
