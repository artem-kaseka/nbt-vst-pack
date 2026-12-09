// NBT VST PACK — Extended Deterministic Musical Demo Timeline & Frame Evaluator
// 124 BPM, 162 beats (~78.39 s):
//   - Studio Rack Gallery Menu intro & selection transitions (hover sweep + click)
//   - Extended 3–4 bar showcases for all 8 instruments
//   - Quick-cut 2-beat montage + 1-beat hyper-cut flash + End Card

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

export interface GalleryHoverCue {
  beat: number;
  instrumentId: InstrumentId;
  clicking?: boolean;
}

export interface GalleryDemoHighlight {
  hoveredId: InstrumentId | null;
  clicking: boolean;
  cursorX: number; // 0..100 (% of 1920 stage width)
  cursorY: number; // 0..100 (% of 1080 stage height)
  visible: boolean;
}

export interface DemoSegment {
  id: string;
  label: string;
  view: 'instrument' | 'gallery' | 'endcard';
  instrumentId: InstrumentId;
  secondaryInstrumentId?: InstrumentId;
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
  galleryCues?: GalleryHoverCue[];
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
  galleryHighlight?: GalleryDemoHighlight | null;
}

const BPM = 124;
const BEAT_SEC = 60 / BPM;

// Card center coordinates in 1920x1080 stage percentage for Gallery cursor glide
const GALLERY_CARD_POS: Record<InstrumentId, { x: number; y: number }> = {
  orbital: { x: 17.6, y: 41.5 },
  kiln:    { x: 39.2, y: 41.5 },
  luthier: { x: 60.8, y: 41.5 },
  mica:    { x: 82.4, y: 41.5 },
  foundry: { x: 17.6, y: 72.5 },
  rosin:   { x: 39.2, y: 72.5 },
  chorale: { x: 60.8, y: 72.5 },
  basalt:  { x: 82.4, y: 72.5 },
};

function interpolateCurve(points: Array<{ beat: number; value: number }>, beat: number): number {
  if (points.length === 0) return 0;
  if (beat <= points[0].beat) return points[0].value;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    if (beat >= a.beat && beat <= b.beat) {
      const span = b.beat - a.beat;
      const t = span > 1e-6 ? (beat - a.beat) / span : 0;
      const eased = 0.5 - 0.5 * Math.cos(Math.PI * t);
      return a.value + (b.value - a.value) * eased;
    }
  }
  return points[points.length - 1].value;
}

function evaluateGalleryHighlight(
  cues: GalleryHoverCue[] | undefined,
  localBeat: number,
  durationBeats: number
): GalleryDemoHighlight | null {
  if (!cues || cues.length === 0) return null;

  let prev = cues[0];
  let next = cues[cues.length - 1];
  for (let i = 0; i < cues.length; i++) {
    if (localBeat >= cues[i].beat) {
      prev = cues[i];
      next = cues[Math.min(cues.length - 1, i + 1)];
    }
  }

  const pA = GALLERY_CARD_POS[prev.instrumentId];
  const pB = GALLERY_CARD_POS[next.instrumentId];
  let cursorX = pA.x;
  let cursorY = pA.y;

  if (prev !== next && next.beat > prev.beat) {
    const span = next.beat - prev.beat;
    // Glide smoothly during the second half of the interval so each card rests nicely under cursor
    const moveStart = prev.beat + span * 0.42;
    const rawT = Math.max(0, Math.min(1, (localBeat - moveStart) / Math.max(0.05, next.beat - moveStart)));
    const eased = 0.5 - 0.5 * Math.cos(Math.PI * rawT);
    cursorX = pA.x + (pB.x - pA.x) * eased;
    cursorY = pA.y + (pB.y - pA.y) * eased;
  }

  const hoveredId =
    prev !== next && localBeat > prev.beat + (next.beat - prev.beat) * 0.72
      ? next.instrumentId
      : prev.instrumentId;

  const isFinalClick =
    Boolean(cues[cues.length - 1].clicking) && localBeat >= Math.max(0, durationBeats - 0.55);

  return {
    hoveredId,
    clicking: isFinalClick,
    cursorX,
    cursorY,
    visible: true,
  };
}

// Helper to build FOUNDRY drum note events for 4 full bars (16 beats = 64 sixteenth steps)
function buildFoundryShowcaseNotes(bars = 4): DemoNoteEvent[] {
  const notes: DemoNoteEvent[] = [];
  const stepBeats = 0.25;
  const totalSteps = bars * 16;

  // MIDI notes: BD=36, RM=37, SD=38, CP=39, CH=42, PC=43, TM=45, OH=46
  const kickBar  = [0, 4, 7, 8, 10, 12, 15];
  const snareBar = [4, 12];
  const clapBar  = [4, 12];
  const rimBar   = [3, 11, 14];
  const percBar  = [2, 9];
  const ohBar    = [6, 14];

  for (let s = 0; s < totalSteps; s++) {
    const stepInBar = s % 16;
    const barIdx = Math.floor(s / 16);
    const isLastBar = barIdx === bars - 1;
    const isEvenBar = barIdx % 2 === 1;
    const swingOff = s % 2 === 1 ? 0.024 : 0;
    const t = s * stepBeats + swingOff;

    const kickHit = kickBar.includes(stepInBar) || (isEvenBar && stepInBar === 14);
    const snareHit =
      snareBar.includes(stepInBar) ||
      (isEvenBar && stepInBar === 15) ||
      (isLastBar && stepInBar >= 12);
    const clapHit = clapBar.includes(stepInBar) || (isLastBar && stepInBar === 14);
    const rimHit = rimBar.includes(stepInBar);
    const percHit = percBar.includes(stepInBar) || (barIdx >= 2 && stepInBar === 13);
    const tomHit =
      (isEvenBar && (stepInBar === 13 || stepInBar === 14)) ||
      (isLastBar && stepInBar >= 11);

    if (kickHit) notes.push({ note: 36, velocity: stepInBar % 4 === 0 ? 1.0 : 0.74, startBeat: t, durationBeats: 0.2 });
    if (snareHit) notes.push({ note: 38, velocity: isLastBar && stepInBar >= 13 ? 0.85 : 0.96, startBeat: t, durationBeats: 0.2 });
    if (clapHit) notes.push({ note: 39, velocity: 0.78, startBeat: t, durationBeats: 0.2 });
    if (rimHit) notes.push({ note: 37, velocity: 0.66, startBeat: t, durationBeats: 0.16 });
    if (percHit) notes.push({ note: 43, velocity: 0.64, startBeat: t, durationBeats: 0.16 });
    if (tomHit) notes.push({ note: 45, velocity: 0.78, startBeat: t, durationBeats: 0.2 });

    if (ohBar.includes(stepInBar)) {
      notes.push({ note: 46, velocity: 0.84, startBeat: t, durationBeats: 0.22 });
    } else {
      notes.push({ note: 42, velocity: stepInBar % 2 === 0 ? 0.84 : 0.44, startBeat: t, durationBeats: 0.12 });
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
    // 0. OPENING GALLERY RACK MENU — Beats 0..10 (4.84 s)
    // Shows all 8 NB3 hardware instruments in the studio rack, sweeps cursor & clicks ORBITAL!
    // =========================================================================
    makeSegment({
      id: 'menu-open-orbital',
      label: 'NBT VST PACK — Studio Rack Menu',
      view: 'gallery',
      instrumentId: 'orbital',
      secondaryInstrumentId: 'kiln',
      presetId: 'nebula-pad',
      startBeat: 0,
      durationBeats: 10,
      notes: [
        // Warm swelling Dm9 synth bed immediately from beat 0
        { note: 38, velocity: 0.88, startBeat: 0.0, durationBeats: 9.6 },
        { note: 50, velocity: 0.84, startBeat: 0.0, durationBeats: 9.6 },
        { note: 57, velocity: 0.82, startBeat: 0.0, durationBeats: 9.6 },
        { note: 60, velocity: 0.84, startBeat: 0.25, durationBeats: 9.35 },
        { note: 64, velocity: 0.88, startBeat: 0.5, durationBeats: 9.1 },
        { note: 69, velocity: 0.9, startBeat: 4.0, durationBeats: 5.6 },
      ],
      secondaryNotes: [
        // Subtle crystalline KILN bell pings as cursor sweeps the rack cards
        { note: 74, velocity: 0.68, startBeat: 1.5, durationBeats: 2.0 },
        { note: 76, velocity: 0.68, startBeat: 3.5, durationBeats: 2.0 },
        { note: 79, velocity: 0.72, startBeat: 5.5, durationBeats: 2.0 },
        { note: 81, velocity: 0.82, startBeat: 7.5, durationBeats: 2.2 },
      ],
      automations: [
        { paramId: 'cutoff', points: [{ beat: 0, value: 900 }, { beat: 6, value: 3400 }, { beat: 10, value: 6800 }] },
        { paramId: 'morph', points: [{ beat: 0, value: 0.15 }, { beat: 10, value: 0.7 }] },
      ],
      galleryCues: [
        { beat: 0.0, instrumentId: 'basalt' },
        { beat: 2.2, instrumentId: 'mica' },
        { beat: 4.2, instrumentId: 'luthier' },
        { beat: 6.2, instrumentId: 'kiln' },
        { beat: 8.0, instrumentId: 'orbital', clicking: true },
      ],
    }),

    // =========================================================================
    // 1. ORBITAL — Beats 10..26 (4 bars = 7.74 s)
    // =========================================================================
    makeSegment({
      id: 'seg-orbital',
      label: 'ORBITAL — Wavetable Synth',
      view: 'instrument',
      instrumentId: 'orbital',
      presetId: 'cosmic-pluck',
      startBeat: 10,
      durationBeats: 16,
      notes: [
        // Bar 1: Dm9 syncopated stab + rising arp
        { note: 50, velocity: 0.95, startBeat: 0.0, durationBeats: 1.75 },
        { note: 57, velocity: 0.85, startBeat: 0.0, durationBeats: 0.7 },
        { note: 60, velocity: 0.88, startBeat: 0.0, durationBeats: 0.7 },
        { note: 64, velocity: 0.92, startBeat: 0.0, durationBeats: 0.7 },
        { note: 65, velocity: 0.86, startBeat: 0.75, durationBeats: 0.65 },
        { note: 69, velocity: 0.92, startBeat: 1.5, durationBeats: 0.9 },
        { note: 72, velocity: 0.9, startBeat: 2.5, durationBeats: 0.65 },
        { note: 69, velocity: 0.82, startBeat: 3.25, durationBeats: 0.65 },

        // Bar 2: Bbmaj9 -> Cadd9 lift
        { note: 46, velocity: 0.95, startBeat: 4.0, durationBeats: 1.8 },
        { note: 58, velocity: 0.82, startBeat: 4.0, durationBeats: 1.5 },
        { note: 62, velocity: 0.86, startBeat: 4.0, durationBeats: 1.5 },
        { note: 65, velocity: 0.88, startBeat: 4.0, durationBeats: 1.5 },
        { note: 69, velocity: 0.9, startBeat: 4.75, durationBeats: 0.9 },
        { note: 48, velocity: 0.95, startBeat: 6.0, durationBeats: 1.8 },
        { note: 60, velocity: 0.85, startBeat: 6.0, durationBeats: 1.7 },
        { note: 64, velocity: 0.9, startBeat: 6.0, durationBeats: 1.7 },
        { note: 67, velocity: 0.92, startBeat: 6.5, durationBeats: 1.2 },
        { note: 74, velocity: 0.95, startBeat: 7.0, durationBeats: 0.9 },

        // Bar 3: Dm9 octave energy + bright wavetable bloom
        { note: 50, velocity: 0.96, startBeat: 8.0, durationBeats: 1.8 },
        { note: 62, velocity: 0.9, startBeat: 8.0, durationBeats: 0.8 },
        { note: 65, velocity: 0.92, startBeat: 8.5, durationBeats: 0.7 },
        { note: 69, velocity: 0.94, startBeat: 9.0, durationBeats: 0.85 },
        { note: 72, velocity: 0.94, startBeat: 9.75, durationBeats: 0.9 },
        { note: 74, velocity: 0.96, startBeat: 10.5, durationBeats: 1.2 },
        { note: 72, velocity: 0.88, startBeat: 11.5, durationBeats: 0.45 },

        // Bar 4: Gm9 -> A7sus4 soaring turnaround
        { note: 43, velocity: 0.94, startBeat: 12.0, durationBeats: 1.9 },
        { note: 58, velocity: 0.86, startBeat: 12.0, durationBeats: 1.8 },
        { note: 62, velocity: 0.88, startBeat: 12.0, durationBeats: 1.8 },
        { note: 65, velocity: 0.9, startBeat: 12.5, durationBeats: 1.4 },
        { note: 45, velocity: 0.95, startBeat: 14.0, durationBeats: 1.9 },
        { note: 57, velocity: 0.88, startBeat: 14.0, durationBeats: 1.8 },
        { note: 64, velocity: 0.92, startBeat: 14.0, durationBeats: 1.8 },
        { note: 69, velocity: 0.94, startBeat: 14.75, durationBeats: 1.1 },
      ],
      automations: [
        { paramId: 'morph', points: [{ beat: 0, value: 0.14 }, { beat: 6, value: 0.72 }, { beat: 11, value: 0.35 }, { beat: 15.8, value: 0.92 }] },
        { paramId: 'cutoff', points: [{ beat: 0, value: 1600 }, { beat: 7, value: 9200 }, { beat: 12, value: 14000 }, { beat: 16, value: 5800 }] },
        { paramId: 'unison', points: [{ beat: 0, value: 0.32 }, { beat: 10, value: 0.86 }, { beat: 16, value: 0.65 }] },
        { paramId: 'resonance', points: [{ beat: 0, value: 0.25 }, { beat: 10, value: 0.52 }, { beat: 16, value: 0.3 }] },
      ],
    }),

    // =========================================================================
    // MENU TRANSITION -> KILN — Beats 26..30 (1 bar = 1.94 s)
    // =========================================================================
    makeSegment({
      id: 'menu-select-kiln',
      label: 'Rack Menu → Select KILN',
      view: 'gallery',
      instrumentId: 'kiln',
      presetId: 'temple-bell',
      startBeat: 26,
      durationBeats: 4,
      notes: [
        { note: 69, velocity: 0.86, startBeat: 0.0, durationBeats: 3.8 },
        { note: 74, velocity: 0.82, startBeat: 1.0, durationBeats: 2.8 },
        { note: 76, velocity: 0.88, startBeat: 2.25, durationBeats: 1.6 },
      ],
      automations: [
        { paramId: 'modIndex', points: [{ beat: 0, value: 0.42 }, { beat: 4, value: 0.68 }] },
      ],
      galleryCues: [
        { beat: 0.0, instrumentId: 'orbital' },
        { beat: 1.6, instrumentId: 'kiln', clicking: true },
      ],
    }),

    // =========================================================================
    // 2. KILN — Beats 30..42 (3 bars = 5.81 s)
    // =========================================================================
    makeSegment({
      id: 'seg-kiln',
      label: 'KILN — 4-Op FM Synth',
      view: 'instrument',
      instrumentId: 'kiln',
      presetId: 'kiln-rhodes',
      startBeat: 30,
      durationBeats: 12,
      notes: [
        // Bar 1: Dm9 lush voiced roll
        { note: 50, velocity: 0.84, startBeat: 0.0, durationBeats: 3.6 },
        { note: 57, velocity: 0.76, startBeat: 0.06, durationBeats: 3.5 },
        { note: 60, velocity: 0.8, startBeat: 0.12, durationBeats: 3.4 },
        { note: 64, velocity: 0.88, startBeat: 0.18, durationBeats: 3.3 },
        { note: 69, velocity: 0.9, startBeat: 1.5, durationBeats: 1.1 },
        { note: 67, velocity: 0.82, startBeat: 2.75, durationBeats: 0.9 },

        // Bar 2: Gm9 -> C13 neo-soul motion
        { note: 55, velocity: 0.86, startBeat: 4.0, durationBeats: 1.9 },
        { note: 58, velocity: 0.78, startBeat: 4.05, durationBeats: 1.85 },
        { note: 62, velocity: 0.82, startBeat: 4.1, durationBeats: 1.8 },
        { note: 65, velocity: 0.88, startBeat: 4.15, durationBeats: 1.75 },
        { note: 48, velocity: 0.86, startBeat: 6.0, durationBeats: 1.9 },
        { note: 58, velocity: 0.8, startBeat: 6.05, durationBeats: 1.85 },
        { note: 64, velocity: 0.84, startBeat: 6.1, durationBeats: 1.8 },
        { note: 69, velocity: 0.9, startBeat: 6.75, durationBeats: 1.1 },

        // Bar 3: Fmaj9 -> A7#5 sparkling chime turnaround
        { note: 53, velocity: 0.86, startBeat: 8.0, durationBeats: 1.9 },
        { note: 60, velocity: 0.8, startBeat: 8.05, durationBeats: 1.85 },
        { note: 64, velocity: 0.86, startBeat: 8.1, durationBeats: 1.8 },
        { note: 67, velocity: 0.88, startBeat: 8.15, durationBeats: 1.75 },
        { note: 57, velocity: 0.88, startBeat: 10.0, durationBeats: 1.85 },
        { note: 61, velocity: 0.8, startBeat: 10.05, durationBeats: 1.8 },
        { note: 65, velocity: 0.86, startBeat: 10.1, durationBeats: 1.75 },
        { note: 72, velocity: 0.94, startBeat: 10.75, durationBeats: 1.15 },
      ],
      automations: [
        { paramId: 'modIndex', points: [{ beat: 0, value: 0.34 }, { beat: 6, value: 0.74 }, { beat: 12, value: 0.56 }] },
        { paramId: 'chorus', points: [{ beat: 0, value: 0.28 }, { beat: 12, value: 0.76 }] },
        { paramId: 'brightness', points: [{ beat: 0, value: 0.52 }, { beat: 8, value: 0.88 }, { beat: 12, value: 0.7 }] },
        { paramId: 'feedback', points: [{ beat: 0, value: 0.18 }, { beat: 9, value: 0.58 }] },
      ],
    }),

    // =========================================================================
    // 3. LUTHIER — Beats 42..54 (3 bars = 5.81 s)
    // =========================================================================
    makeSegment({
      id: 'seg-luthier',
      label: 'LUTHIER — Plucked String',
      view: 'instrument',
      instrumentId: 'luthier',
      presetId: 'walnut-acoustic',
      startBeat: 42,
      durationBeats: 12,
      notes: [
        // Bar 1: D minor fingerstyle
        { note: 50, velocity: 0.92, startBeat: 0.0, durationBeats: 1.9 },
        { note: 57, velocity: 0.76, startBeat: 0.5, durationBeats: 1.4 },
        { note: 62, velocity: 0.84, startBeat: 1.0, durationBeats: 1.2 },
        { note: 65, velocity: 0.88, startBeat: 1.5, durationBeats: 1.1 },
        { note: 69, velocity: 0.94, startBeat: 2.0, durationBeats: 1.8 },
        { note: 65, velocity: 0.78, startBeat: 2.5, durationBeats: 1.1 },
        { note: 64, velocity: 0.82, startBeat: 3.0, durationBeats: 0.9 },
        { note: 62, velocity: 0.76, startBeat: 3.5, durationBeats: 0.8 },

        // Bar 2: Bb -> C open voicings
        { note: 46, velocity: 0.92, startBeat: 4.0, durationBeats: 1.9 },
        { note: 53, velocity: 0.78, startBeat: 4.5, durationBeats: 1.3 },
        { note: 58, velocity: 0.84, startBeat: 5.0, durationBeats: 1.2 },
        { note: 62, velocity: 0.88, startBeat: 5.5, durationBeats: 1.0 },
        { note: 48, velocity: 0.94, startBeat: 6.0, durationBeats: 1.9 },
        { note: 55, velocity: 0.8, startBeat: 6.5, durationBeats: 1.3 },
        { note: 60, velocity: 0.88, startBeat: 7.0, durationBeats: 1.1 },
        { note: 64, velocity: 0.92, startBeat: 7.5, durationBeats: 0.9 },

        // Bar 3: High harmonic harp cascade on Dm9
        { note: 50, velocity: 0.94, startBeat: 8.0, durationBeats: 3.6 },
        { note: 57, velocity: 0.84, startBeat: 8.25, durationBeats: 3.2 },
        { note: 62, velocity: 0.88, startBeat: 8.5, durationBeats: 3.0 },
        { note: 65, velocity: 0.9, startBeat: 9.0, durationBeats: 2.6 },
        { note: 69, velocity: 0.94, startBeat: 9.5, durationBeats: 2.2 },
        { note: 74, velocity: 0.96, startBeat: 10.0, durationBeats: 1.8 },
        { note: 72, velocity: 0.88, startBeat: 10.75, durationBeats: 1.1 },
        { note: 69, velocity: 0.9, startBeat: 11.25, durationBeats: 0.7 },
      ],
      automations: [
        { paramId: 'pickPos', points: [{ beat: 0, value: 0.38 }, { beat: 6, value: 0.14 }, { beat: 12, value: 0.08 }] },
        { paramId: 'brightness', points: [{ beat: 0, value: 0.52 }, { beat: 12, value: 0.88 }] },
        { paramId: 'body', points: [{ beat: 0, value: 0.78 }, { beat: 12, value: 0.52 }] },
      ],
    }),

    // =========================================================================
    // 4. MICA — Beats 54..66 (3 bars = 5.81 s)
    // =========================================================================
    makeSegment({
      id: 'seg-mica',
      label: 'MICA — Granular Synth',
      view: 'instrument',
      instrumentId: 'mica',
      presetId: 'crystalline-cloud',
      startBeat: 54,
      durationBeats: 12,
      notes: [
        // Bar 1: Dm11 cloud
        { note: 50, velocity: 0.86, startBeat: 0.0, durationBeats: 3.9 },
        { note: 57, velocity: 0.82, startBeat: 0.0, durationBeats: 3.9 },
        { note: 64, velocity: 0.88, startBeat: 0.25, durationBeats: 3.65 },
        { note: 69, velocity: 0.85, startBeat: 0.75, durationBeats: 3.15 },

        // Bar 2: Fmaj9 cloud
        { note: 53, velocity: 0.88, startBeat: 4.0, durationBeats: 3.9 },
        { note: 60, velocity: 0.84, startBeat: 4.0, durationBeats: 3.9 },
        { note: 64, velocity: 0.9, startBeat: 4.25, durationBeats: 3.65 },
        { note: 72, velocity: 0.88, startBeat: 5.0, durationBeats: 2.9 },

        // Bar 3: Am9 shimmer freeze swirl
        { note: 57, velocity: 0.9, startBeat: 8.0, durationBeats: 3.9 },
        { note: 64, velocity: 0.88, startBeat: 8.0, durationBeats: 3.9 },
        { note: 67, velocity: 0.88, startBeat: 8.25, durationBeats: 3.65 },
        { note: 71, velocity: 0.92, startBeat: 8.75, durationBeats: 3.15 },
      ],
      automations: [
        { paramId: 'position', points: [{ beat: 0, value: 0.14 }, { beat: 8, value: 0.82 }, { beat: 12, value: 0.45 }] },
        { paramId: 'spray', points: [{ beat: 0, value: 0.2 }, { beat: 6, value: 0.76 }, { beat: 12, value: 0.5 }] },
        { paramId: 'reverse', points: [{ beat: 0, value: 0.1 }, { beat: 7, value: 0.82 }, { beat: 12, value: 0.4 }] },
        { paramId: 'density', points: [{ beat: 0, value: 14 }, { beat: 9, value: 36 }] },
        { paramId: 'freeze', points: [{ beat: 0, value: 0 }, { beat: 8.0, value: 1 }, { beat: 11.2, value: 0 }] },
      ],
    }),

    // =========================================================================
    // MENU TRANSITION -> FOUNDRY — Beats 66..70 (1 bar = 1.94 s)
    // =========================================================================
    makeSegment({
      id: 'menu-select-foundry',
      label: 'Rack Menu → Select FOUNDRY',
      view: 'gallery',
      instrumentId: 'foundry',
      presetId: 'forge-electro',
      startBeat: 66,
      durationBeats: 4,
      notes: [
        // Punchy building drum fill right inside the rack selection transition!
        { note: 36, velocity: 0.92, startBeat: 0.0, durationBeats: 0.25 },
        { note: 45, velocity: 0.78, startBeat: 1.0, durationBeats: 0.25 },
        { note: 45, velocity: 0.84, startBeat: 1.5, durationBeats: 0.25 },
        { note: 38, velocity: 0.86, startBeat: 2.0, durationBeats: 0.22 },
        { note: 38, velocity: 0.9, startBeat: 2.5, durationBeats: 0.22 },
        { note: 38, velocity: 0.94, startBeat: 3.0, durationBeats: 0.2 },
        { note: 38, velocity: 0.98, startBeat: 3.25, durationBeats: 0.2 },
        { note: 39, velocity: 0.95, startBeat: 3.5, durationBeats: 0.25 },
        { note: 46, velocity: 0.92, startBeat: 3.75, durationBeats: 0.22 },
      ],
      automations: [
        { paramId: 'drive', points: [{ beat: 0, value: 0.22 }, { beat: 4, value: 0.65 }] },
      ],
      galleryCues: [
        { beat: 0.0, instrumentId: 'mica' },
        { beat: 1.6, instrumentId: 'foundry', clicking: true },
      ],
    }),

    // =========================================================================
    // 5. FOUNDRY — Beats 70..86 (4 bars = 7.74 s)
    // =========================================================================
    makeSegment({
      id: 'seg-foundry',
      label: 'FOUNDRY — Drum Machine',
      view: 'instrument',
      instrumentId: 'foundry',
      presetId: 'forge-electro',
      startBeat: 70,
      durationBeats: 16,
      notes: buildFoundryShowcaseNotes(4),
      automations: [
        { paramId: 'drive', points: [{ beat: 0, value: 0.26 }, { beat: 8, value: 0.82 }, { beat: 13, value: 0.45 }, { beat: 16, value: 0.76 }] },
        { paramId: 'hatDecay', points: [{ beat: 0, value: 0.08 }, { beat: 6, value: 0.26 }, { beat: 12, value: 0.1 }, { beat: 16, value: 0.22 }] },
        { paramId: 'kickTune', points: [{ beat: 0, value: 0 }, { beat: 8, value: -4 }, { beat: 16, value: 2 }] },
        { paramId: 'snareSnap', points: [{ beat: 0, value: 0.58 }, { beat: 12, value: 0.94 }] },
      ],
    }),

    // =========================================================================
    // 6. ROSIN — Beats 86..98 (3 bars = 5.81 s)
    // =========================================================================
    makeSegment({
      id: 'seg-rosin',
      label: 'ROSIN — Bowed / Modal Synth',
      view: 'instrument',
      instrumentId: 'rosin',
      presetId: 'amber-cello',
      startBeat: 86,
      durationBeats: 12,
      notes: [
        // Expressive singing cello drone + soaring 3-bar bowed melody
        { note: 38, velocity: 0.88, startBeat: 0.0, durationBeats: 11.7 },
        { note: 50, velocity: 0.88, startBeat: 0.0, durationBeats: 1.9 },
        { note: 57, velocity: 0.92, startBeat: 1.9, durationBeats: 2.0 },
        { note: 60, velocity: 0.94, startBeat: 3.9, durationBeats: 1.3 },
        { note: 62, velocity: 0.96, startBeat: 5.2, durationBeats: 1.6 },
        { note: 65, velocity: 0.95, startBeat: 6.8, durationBeats: 1.2 },
        { note: 69, velocity: 0.96, startBeat: 8.0, durationBeats: 2.0 },
        { note: 67, velocity: 0.92, startBeat: 10.0, durationBeats: 1.0 },
        { note: 65, velocity: 0.94, startBeat: 11.0, durationBeats: 0.9 },
      ],
      automations: [
        { paramId: 'bowPressure', points: [{ beat: 0, value: 0.45 }, { beat: 6, value: 0.88 }, { beat: 12, value: 0.65 }] },
        { paramId: 'brightness', points: [{ beat: 0, value: 0.44 }, { beat: 9, value: 0.88 }] },
        { paramId: 'vibrato', points: [{ beat: 0, value: 0.2 }, { beat: 8, value: 0.72 }] },
        { paramId: 'inharmonicity', points: [{ beat: 0, value: 0.1 }, { beat: 10, value: 0.42 }] },
      ],
    }),

    // =========================================================================
    // 7. CHORALE — Beats 98..110 (3 bars = 5.81 s)
    // =========================================================================
    makeSegment({
      id: 'seg-chorale',
      label: 'CHORALE — Vocal Formant Synth',
      view: 'instrument',
      instrumentId: 'chorale',
      presetId: 'cathedral-aah',
      startBeat: 98,
      durationBeats: 12,
      notes: [
        // Bar 1: Dm choir
        { note: 50, velocity: 0.86, startBeat: 0.0, durationBeats: 3.9 },
        { note: 57, velocity: 0.84, startBeat: 0.0, durationBeats: 3.9 },
        { note: 65, velocity: 0.88, startBeat: 0.0, durationBeats: 3.9 },

        // Bar 2: Bb -> C choir swell
        { note: 46, velocity: 0.86, startBeat: 4.0, durationBeats: 1.95 },
        { note: 58, velocity: 0.84, startBeat: 4.0, durationBeats: 1.95 },
        { note: 62, velocity: 0.88, startBeat: 4.0, durationBeats: 1.95 },
        { note: 48, velocity: 0.88, startBeat: 6.0, durationBeats: 1.95 },
        { note: 60, velocity: 0.86, startBeat: 6.0, durationBeats: 1.95 },
        { note: 64, velocity: 0.9, startBeat: 6.0, durationBeats: 1.95 },

        // Bar 3: Dm9 soaring soprano resolution
        { note: 50, velocity: 0.88, startBeat: 8.0, durationBeats: 3.9 },
        { note: 57, velocity: 0.86, startBeat: 8.0, durationBeats: 3.9 },
        { note: 62, velocity: 0.9, startBeat: 8.0, durationBeats: 3.9 },
        { note: 69, velocity: 0.92, startBeat: 8.5, durationBeats: 3.4 },
      ],
      automations: [
        { paramId: 'vowel', points: [{ beat: 0, value: 0.0 }, { beat: 3.0, value: 1.0 }, { beat: 6.0, value: 2.0 }, { beat: 9.0, value: 3.0 }, { beat: 11.8, value: 4.0 }] },
        { paramId: 'formantShift', points: [{ beat: 0, value: -2.5 }, { beat: 6, value: 3.5 }, { beat: 12, value: 0.5 }] },
        { paramId: 'spread', points: [{ beat: 0, value: 0.55 }, { beat: 12, value: 0.92 }] },
      ],
    }),

    // =========================================================================
    // MENU TRANSITION -> BASALT — Beats 110..114 (1 bar = 1.94 s)
    // =========================================================================
    makeSegment({
      id: 'menu-select-basalt',
      label: 'Rack Menu → Select BASALT',
      view: 'gallery',
      instrumentId: 'basalt',
      presetId: 'acid-squelch',
      startBeat: 110,
      durationBeats: 4,
      notes: [
        // Filtered acid sub-pulse teaser while clicking BASALT in the rack!
        { note: 38, velocity: 0.88, startBeat: 0.0, durationBeats: 0.8 },
        { note: 38, velocity: 0.92, startBeat: 1.0, durationBeats: 0.8 },
        { note: 45, velocity: 0.94, startBeat: 2.0, durationBeats: 0.85 },
        { note: 50, velocity: 0.98, startBeat: 3.0, durationBeats: 0.95 },
      ],
      automations: [
        { paramId: 'cutoff', points: [{ beat: 0, value: 240 }, { beat: 4, value: 1950 }] },
        { paramId: 'resonance', points: [{ beat: 0, value: 0.55 }, { beat: 4, value: 0.84 }] },
      ],
      galleryCues: [
        { beat: 0.0, instrumentId: 'chorale' },
        { beat: 1.6, instrumentId: 'basalt', clicking: true },
      ],
    }),

    // =========================================================================
    // 8. BASALT — Beats 114..130 (4 bars = 7.74 s)
    // =========================================================================
    makeSegment({
      id: 'seg-basalt',
      label: 'BASALT — Mono Acid Bass',
      view: 'instrument',
      instrumentId: 'basalt',
      presetId: 'acid-squelch',
      startBeat: 114,
      durationBeats: 16,
      notes: [
        // Bar 1: Classic 303 D-minor acid groove
        { note: 38, velocity: 0.96, startBeat: 0.0, durationBeats: 0.22 },
        { note: 38, velocity: 0.65, startBeat: 0.25, durationBeats: 0.3 },
        { note: 50, velocity: 0.96, startBeat: 0.5, durationBeats: 0.22 },
        { note: 38, velocity: 0.65, startBeat: 0.75, durationBeats: 0.2 },
        { note: 41, velocity: 0.72, startBeat: 1.0, durationBeats: 0.3 },
        { note: 45, velocity: 0.96, startBeat: 1.25, durationBeats: 0.22 },
        { note: 38, velocity: 0.65, startBeat: 1.5, durationBeats: 0.22 },
        { note: 48, velocity: 0.94, startBeat: 2.0, durationBeats: 0.3 },
        { note: 50, velocity: 0.96, startBeat: 2.25, durationBeats: 0.24 },
        { note: 45, velocity: 0.72, startBeat: 2.5, durationBeats: 0.2 },
        { note: 38, velocity: 0.96, startBeat: 2.75, durationBeats: 0.22 },
        { note: 43, velocity: 0.74, startBeat: 3.0, durationBeats: 0.3 },
        { note: 45, velocity: 0.95, startBeat: 3.25, durationBeats: 0.22 },
        { note: 41, velocity: 0.7, startBeat: 3.5, durationBeats: 0.22 },
        { note: 36, velocity: 0.95, startBeat: 3.75, durationBeats: 0.22 },

        // Bar 2: Higher octave squelch slides
        { note: 38, velocity: 0.98, startBeat: 4.0, durationBeats: 0.22 },
        { note: 50, velocity: 0.96, startBeat: 4.25, durationBeats: 0.32 },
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

        // Bar 3: Syncopated acid tension
        { note: 38, velocity: 0.98, startBeat: 8.0, durationBeats: 0.22 },
        { note: 41, velocity: 0.9, startBeat: 8.25, durationBeats: 0.32 },
        { note: 50, velocity: 0.98, startBeat: 8.5, durationBeats: 0.22 },
        { note: 53, velocity: 0.92, startBeat: 8.75, durationBeats: 0.22 },
        { note: 50, velocity: 0.78, startBeat: 9.0, durationBeats: 0.3 },
        { note: 45, velocity: 0.96, startBeat: 9.25, durationBeats: 0.22 },
        { note: 38, velocity: 0.72, startBeat: 9.5, durationBeats: 0.22 },
        { note: 48, velocity: 0.96, startBeat: 10.0, durationBeats: 0.3 },
        { note: 53, velocity: 0.98, startBeat: 10.25, durationBeats: 0.24 },
        { note: 57, velocity: 0.98, startBeat: 10.5, durationBeats: 0.3 },
        { note: 50, velocity: 0.94, startBeat: 10.75, durationBeats: 0.22 },
        { note: 45, velocity: 0.82, startBeat: 11.0, durationBeats: 0.3 },
        { note: 48, velocity: 0.96, startBeat: 11.25, durationBeats: 0.22 },
        { note: 50, velocity: 0.98, startBeat: 11.5, durationBeats: 0.45 },

        // Bar 4: Full-resonance scream peak
        { note: 38, velocity: 0.98, startBeat: 12.0, durationBeats: 0.22 },
        { note: 50, velocity: 0.98, startBeat: 12.25, durationBeats: 0.32 },
        { note: 57, velocity: 0.98, startBeat: 12.5, durationBeats: 0.24 },
        { note: 53, velocity: 0.92, startBeat: 12.75, durationBeats: 0.22 },
        { note: 50, velocity: 0.96, startBeat: 13.0, durationBeats: 0.3 },
        { note: 57, velocity: 0.98, startBeat: 13.25, durationBeats: 0.24 },
        { note: 60, velocity: 0.98, startBeat: 13.5, durationBeats: 0.32 },
        { note: 62, velocity: 0.98, startBeat: 14.0, durationBeats: 0.45 },
        { note: 57, velocity: 0.96, startBeat: 14.5, durationBeats: 0.24 },
        { note: 53, velocity: 0.94, startBeat: 14.75, durationBeats: 0.24 },
        { note: 50, velocity: 0.96, startBeat: 15.0, durationBeats: 0.35 },
        { note: 45, velocity: 0.95, startBeat: 15.35, durationBeats: 0.3 },
        { note: 38, velocity: 0.98, startBeat: 15.65, durationBeats: 0.32 },
      ],
      automations: [
        { paramId: 'cutoff', points: [{ beat: 0, value: 360 }, { beat: 6, value: 1950 }, { beat: 10, value: 1100 }, { beat: 15.2, value: 4200 }] },
        { paramId: 'resonance', points: [{ beat: 0, value: 0.62 }, { beat: 8, value: 0.88 }, { beat: 16, value: 0.92 }] },
        { paramId: 'drive', points: [{ beat: 0, value: 0.36 }, { beat: 14, value: 0.86 }] },
        { paramId: 'envMod', points: [{ beat: 0, value: 0.58 }, { beat: 12, value: 0.92 }] },
      ],
    }),

    // =========================================================================
    // 9. QUICK-CUT MONTAGE — Beats 130..146 (8 x 2-beat cuts on the beat!)
    // =========================================================================
    makeSegment({
      id: 'montage-1-orbital',
      label: 'ORBITAL',
      view: 'instrument',
      instrumentId: 'orbital',
      presetId: 'titanium-lead',
      startBeat: 130,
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
      startBeat: 132,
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
      startBeat: 134,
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
      startBeat: 136,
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
      startBeat: 138,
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
      startBeat: 140,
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
      startBeat: 142,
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
      startBeat: 144,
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
    // 10. HYPER-CUT FLASH — Beats 146..154 (8 x 1-beat hits cycling all 8!)
    // =========================================================================
    makeSegment({
      id: 'flash-1-orbital', label: 'ORBITAL', view: 'instrument', instrumentId: 'orbital', presetId: 'cosmic-pluck',
      startBeat: 146, durationBeats: 1,
      notes: [{ note: 62, velocity: 0.95, startBeat: 0, durationBeats: 0.85 }, { note: 69, velocity: 0.92, startBeat: 0, durationBeats: 0.85 }],
      automations: [],
    }),
    makeSegment({
      id: 'flash-2-kiln', label: 'KILN', view: 'instrument', instrumentId: 'kiln', presetId: 'ceramic-marimba',
      startBeat: 147, durationBeats: 1,
      notes: [{ note: 65, velocity: 0.95, startBeat: 0, durationBeats: 0.5 }, { note: 72, velocity: 0.92, startBeat: 0.5, durationBeats: 0.45 }],
      automations: [],
    }),
    makeSegment({
      id: 'flash-3-luthier', label: 'LUTHIER', view: 'instrument', instrumentId: 'luthier', presetId: 'brass-harpsichord',
      startBeat: 148, durationBeats: 1,
      notes: [{ note: 64, velocity: 0.95, startBeat: 0, durationBeats: 0.5 }, { note: 69, velocity: 0.95, startBeat: 0.5, durationBeats: 0.45 }],
      automations: [],
    }),
    makeSegment({
      id: 'flash-4-mica', label: 'MICA', view: 'instrument', instrumentId: 'mica', presetId: 'frozen-shimmer',
      startBeat: 149, durationBeats: 1,
      notes: [{ note: 60, velocity: 0.9, startBeat: 0, durationBeats: 0.9 }, { note: 67, velocity: 0.9, startBeat: 0, durationBeats: 0.9 }],
      automations: [],
    }),
    makeSegment({
      id: 'flash-5-foundry', label: 'FOUNDRY', view: 'instrument', instrumentId: 'foundry', presetId: 'sub-industrial',
      startBeat: 150, durationBeats: 1,
      notes: [
        { note: 36, velocity: 1.0, startBeat: 0, durationBeats: 0.25 },
        { note: 38, velocity: 0.98, startBeat: 0.5, durationBeats: 0.25 },
        { note: 46, velocity: 0.85, startBeat: 0.75, durationBeats: 0.22 },
      ],
      automations: [],
    }),
    makeSegment({
      id: 'flash-6-rosin', label: 'ROSIN', view: 'instrument', instrumentId: 'rosin', presetId: 'vibe-bar',
      startBeat: 151, durationBeats: 1,
      notes: [{ note: 69, velocity: 0.95, startBeat: 0, durationBeats: 0.9 }, { note: 74, velocity: 0.92, startBeat: 0.25, durationBeats: 0.7 }],
      automations: [],
    }),
    makeSegment({
      id: 'flash-7-chorale', label: 'CHORALE', view: 'instrument', instrumentId: 'chorale', presetId: 'soprano-ooh',
      startBeat: 152, durationBeats: 1,
      notes: [{ note: 62, velocity: 0.92, startBeat: 0, durationBeats: 0.9 }, { note: 69, velocity: 0.92, startBeat: 0, durationBeats: 0.9 }],
      automations: [],
    }),
    makeSegment({
      id: 'flash-8-basalt', label: 'BASALT', view: 'instrument', instrumentId: 'basalt', presetId: 'acid-squelch',
      startBeat: 153, durationBeats: 1,
      notes: [
        { note: 38, velocity: 0.98, startBeat: 0, durationBeats: 0.3 },
        { note: 50, velocity: 0.98, startBeat: 0.25, durationBeats: 0.3 },
        { note: 57, velocity: 0.98, startBeat: 0.5, durationBeats: 0.45 },
      ],
      automations: [{ paramId: 'cutoff', points: [{ beat: 0, value: 1400 }, { beat: 1, value: 4500 }] }],
    }),

    // =========================================================================
    // 11. END CARD — Beats 154..162 (2 bars = 3.87 s)
    // =========================================================================
    makeSegment({
      id: 'seg-endcard',
      label: 'NBT VST PACK — 8 Real DSP Instruments',
      view: 'endcard',
      instrumentId: 'orbital',
      secondaryInstrumentId: 'kiln',
      presetId: 'nebula-pad',
      startBeat: 154,
      durationBeats: 8,
      notes: [
        { note: 38, velocity: 0.9, startBeat: 0.0, durationBeats: 5.5 },
        { note: 50, velocity: 0.85, startBeat: 0.0, durationBeats: 5.5 },
        { note: 57, velocity: 0.84, startBeat: 0.0, durationBeats: 5.5 },
        { note: 64, velocity: 0.88, startBeat: 0.0, durationBeats: 5.5 },
        { note: 69, velocity: 0.9, startBeat: 0.0, durationBeats: 5.5 },
      ],
      secondaryNotes: [
        { note: 74, velocity: 0.82, startBeat: 0.0, durationBeats: 4.0 },
        { note: 81, velocity: 0.72, startBeat: 0.5, durationBeats: 3.5 },
      ],
      automations: [
        { paramId: 'cutoff', points: [{ beat: 0, value: 6200 }, { beat: 4, value: 2400 }, { beat: 8, value: 900 }] },
        { paramId: 'space', points: [{ beat: 0, value: 0.68 }, { beat: 8, value: 0.82 }] },
      ],
    }),
  ];

  const totalBeats = 162; // 40.5 bars at 124 BPM = 78.387 s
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
      galleryHighlight: null,
    };
  }

  const localBeat = Math.max(0, beat - seg.startBeat);
  const segmentProgress = Math.max(0, Math.min(1, localBeat / Math.max(1e-6, seg.durationBeats)));

  const spec = INSTRUMENTS[seg.instrumentId];
  const preset = spec.presets.find((p) => p.id === seg.presetId) ?? spec.presets[0];
  const params: Record<string, number> = {
    ...getDefaultParams(seg.instrumentId),
    ...(preset ? preset.params : {}),
  };
  for (const auto of seg.automations) {
    params[auto.paramId] = interpolateCurve(auto.points, localBeat);
  }

  const activeNotes: number[] = [];
  const activePadsSet = new Set<number>();
  const padHoldBeats = 0.22;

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
  const galleryHighlight =
    seg.view === 'gallery'
      ? evaluateGalleryHighlight(seg.galleryCues, localBeat, seg.durationBeats)
      : null;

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
    galleryHighlight,
  };
}
