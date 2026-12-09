// NBT VST PACK — Epic 3-Act Cinematic Demo Timeline & Symphonic Frame Evaluator
// 124 BPM, 174 beats (~84.19 s):
//   ACT I   (0:00–0:21): Studio Rack Menu dive -> ORBITAL -> LUTHIER
//   ACT II  (0:21–0:46): Rack Menu -> KILN -> MICA -> ROSIN -> Rack Menu Drum Fill
//   ACT III (0:46–1:12): FOUNDRY Drop -> CHORALE Epic Choir + Drums -> Rack Menu -> BASALT Acid + Drums
//   FINALE  (1:12–1:24): ALL 8 DSP ENGINES PLAYING SIMULTANEOUSLY (2-beat -> 1-beat -> 0.5-beat cuts!)
//   ENDCARD (1:24–1:29): Impact hit + Cathedral chord tail fading to black

import { FOUNDRY_DRUM_PADS, getDefaultParams, INSTRUMENTS } from './registry.ts';
import type { InstrumentId } from './types.ts';

export interface DemoNoteEvent {
  note: number;
  velocity: number;
  startBeat: number; // relative to segment/track start (1 bar = 4 beats)
  durationBeats: number;
}

export interface DemoParamAutomation {
  paramId: string;
  points: Array<{ beat: number; value: number }>;
}

export interface DemoBackingLayer {
  instrumentId: InstrumentId;
  presetId: string;
  gain: number; // 0..1 stem mix level relative to hero (1.0)
  notes: DemoNoteEvent[];
  automations?: DemoParamAutomation[];
}

export interface DemoContinuousTrack {
  instrumentId: InstrumentId;
  presetId: string;
  startBeat: number;
  durationBeats: number;
  gain: number;
  notes: DemoNoteEvent[];
  automations: DemoParamAutomation[];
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

export interface CinemaCameraState {
  scale: number;
  tx: number;
  ty: number;
  rotX: number;
  rotY: number;
  fadeBlack: number;
  flashWhite: number;
  vignette: number;
  accentGlow: number;
  accentColor: string;
}

export interface CinemaBannerState {
  eyebrow: string;
  title: string;
  accentColor: string;
  opacity: number;
  offsetY: number;
}

export interface DemoSegment {
  id: string;
  label: string;
  eyebrow?: string;
  subtitle?: string;
  view: 'instrument' | 'gallery' | 'endcard';
  instrumentId: InstrumentId;
  secondaryInstrumentId?: InstrumentId;
  presetId: string;
  startBeat: number;
  durationBeats: number;
  startSec: number;
  endSec: number;
  heroGain?: number;
  beatPunch?: number; // 0..1 beat-synced camera punch intensity
  impactCut?: boolean; // brief optical flash on cut entry
  useFinaleTrack?: boolean; // pull audio & UI telemetry from timeline.finaleTracks
  notes: DemoNoteEvent[];
  secondaryNotes?: DemoNoteEvent[];
  backingLayers?: DemoBackingLayer[];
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
  finaleTracks: DemoContinuousTrack[];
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
  camera?: CinemaCameraState | null;
  banner?: CinemaBannerState | null;
}

const BPM = 124;
const BEAT_SEC = 60 / BPM;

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

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function easeInOut(t: number): number {
  const c = clamp01(t);
  return 0.5 - 0.5 * Math.cos(Math.PI * c);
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
    const moveStart = prev.beat + span * 0.4;
    const rawT = clamp01((localBeat - moveStart) / Math.max(0.05, next.beat - moveStart));
    const eased = easeInOut(rawT);
    cursorX = pA.x + (pB.x - pA.x) * eased;
    cursorY = pA.y + (pB.y - pA.y) * eased;
  }

  const hoveredId =
    prev !== next && localBeat > prev.beat + (next.beat - prev.beat) * 0.7
      ? next.instrumentId
      : prev.instrumentId;

  const isFinalClick =
    Boolean(cues[cues.length - 1].clicking) && localBeat >= Math.max(0, durationBeats - 0.7);

  return {
    hoveredId,
    clicking: isFinalClick,
    cursorX,
    cursorY,
    visible: true,
  };
}

// Driving drum pattern builder (bars of 16th steps)
function buildFoundryGroove(bars: number, style: 'hero' | 'cinematic' | 'tick' | 'finale'): DemoNoteEvent[] {
  const notes: DemoNoteEvent[] = [];
  const stepBeats = 0.25;
  const totalSteps = bars * 16;

  if (style === 'tick') {
    for (let s = 0; s < totalSteps; s++) {
      const stepInBar = s % 16;
      const t = s * stepBeats + (s % 2 === 1 ? 0.02 : 0);
      if (stepInBar % 2 === 0) {
        notes.push({ note: 42, velocity: stepInBar % 4 === 0 ? 0.65 : 0.35, startBeat: t, durationBeats: 0.1 });
      }
      if (stepInBar === 6 || stepInBar === 14) {
        notes.push({ note: 37, velocity: 0.58, startBeat: t, durationBeats: 0.14 });
      }
      if (stepInBar === 12) {
        notes.push({ note: 43, velocity: 0.52, startBeat: t, durationBeats: 0.14 });
      }
    }
    return notes;
  }

  const kickBar =
    style === 'cinematic'
      ? [0, 3, 6, 8, 10, 14]
      : style === 'finale'
        ? [0, 4, 8, 10, 12, 14]
        : [0, 4, 7, 8, 10, 12, 15];
  const snareBar = [4, 12];
  const clapBar = [4, 12];
  const rimBar = [3, 11];
  const percBar = [2, 9];
  const ohBar = [6, 14];

  for (let s = 0; s < totalSteps; s++) {
    const stepInBar = s % 16;
    const barIdx = Math.floor(s / 16);
    const isLastBar = barIdx === bars - 1;
    const isEvenBar = barIdx % 2 === 1;
    const swingOff = s % 2 === 1 ? 0.02 : 0;
    const t = s * stepBeats + swingOff;

    const kickHit = kickBar.includes(stepInBar) || (isEvenBar && stepInBar === 14);
    const snareHit =
      snareBar.includes(stepInBar) ||
      (isEvenBar && stepInBar === 15) ||
      (isLastBar && stepInBar >= 12);
    const clapHit = clapBar.includes(stepInBar) || (isLastBar && stepInBar === 14);
    const rimHit = style !== 'cinematic' && rimBar.includes(stepInBar);
    const percHit = percBar.includes(stepInBar) || (barIdx >= 2 && stepInBar === 13);
    const tomHit =
      (isEvenBar && (stepInBar === 13 || stepInBar === 14)) ||
      (isLastBar && stepInBar >= 11);

    if (kickHit) notes.push({ note: 36, velocity: stepInBar % 4 === 0 ? 1.0 : 0.78, startBeat: t, durationBeats: 0.2 });
    if (snareHit) notes.push({ note: 38, velocity: isLastBar && stepInBar >= 13 ? 0.9 : 0.96, startBeat: t, durationBeats: 0.2 });
    if (clapHit) notes.push({ note: 39, velocity: 0.8, startBeat: t, durationBeats: 0.2 });
    if (rimHit) notes.push({ note: 37, velocity: 0.65, startBeat: t, durationBeats: 0.15 });
    if (percHit) notes.push({ note: 43, velocity: 0.62, startBeat: t, durationBeats: 0.15 });
    if (tomHit) notes.push({ note: 45, velocity: 0.82, startBeat: t, durationBeats: 0.2 });

    if (ohBar.includes(stepInBar)) {
      notes.push({ note: 46, velocity: 0.84, startBeat: t, durationBeats: 0.22 });
    } else {
      notes.push({ note: 42, velocity: stepInBar % 2 === 0 ? 0.82 : 0.44, startBeat: t, durationBeats: 0.12 });
    }
  }
  return notes;
}

// 4-bar driving 303 acid pattern (16 beats)
function buildAcidLine(bars: number): DemoNoteEvent[] {
  const baseBar: DemoNoteEvent[] = [
    { note: 38, velocity: 0.96, startBeat: 0.0, durationBeats: 0.22 },
    { note: 38, velocity: 0.68, startBeat: 0.25, durationBeats: 0.3 },
    { note: 50, velocity: 0.98, startBeat: 0.5, durationBeats: 0.22 },
    { note: 38, velocity: 0.68, startBeat: 0.75, durationBeats: 0.2 },
    { note: 41, velocity: 0.78, startBeat: 1.0, durationBeats: 0.3 },
    { note: 45, velocity: 0.96, startBeat: 1.25, durationBeats: 0.22 },
    { note: 38, velocity: 0.68, startBeat: 1.5, durationBeats: 0.22 },
    { note: 48, velocity: 0.96, startBeat: 2.0, durationBeats: 0.3 },
    { note: 50, velocity: 0.98, startBeat: 2.25, durationBeats: 0.24 },
    { note: 45, velocity: 0.74, startBeat: 2.5, durationBeats: 0.2 },
    { note: 38, velocity: 0.96, startBeat: 2.75, durationBeats: 0.22 },
    { note: 43, velocity: 0.78, startBeat: 3.0, durationBeats: 0.3 },
    { note: 45, velocity: 0.96, startBeat: 3.25, durationBeats: 0.22 },
    { note: 41, velocity: 0.74, startBeat: 3.5, durationBeats: 0.22 },
    { note: 36, velocity: 0.96, startBeat: 3.75, durationBeats: 0.22 },
  ];
  const highBar: DemoNoteEvent[] = [
    { note: 38, velocity: 0.98, startBeat: 0.0, durationBeats: 0.22 },
    { note: 50, velocity: 0.96, startBeat: 0.25, durationBeats: 0.32 },
    { note: 53, velocity: 0.98, startBeat: 0.5, durationBeats: 0.24 },
    { note: 38, velocity: 0.72, startBeat: 0.75, durationBeats: 0.2 },
    { note: 45, velocity: 0.96, startBeat: 1.0, durationBeats: 0.3 },
    { note: 48, velocity: 0.98, startBeat: 1.25, durationBeats: 0.24 },
    { note: 38, velocity: 0.72, startBeat: 1.5, durationBeats: 0.22 },
    { note: 50, velocity: 0.98, startBeat: 2.0, durationBeats: 0.32 },
    { note: 57, velocity: 0.98, startBeat: 2.25, durationBeats: 0.25 },
    { note: 53, velocity: 0.9, startBeat: 2.5, durationBeats: 0.22 },
    { note: 50, velocity: 0.96, startBeat: 2.75, durationBeats: 0.22 },
    { note: 45, velocity: 0.88, startBeat: 3.0, durationBeats: 0.3 },
    { note: 41, velocity: 0.94, startBeat: 3.25, durationBeats: 0.22 },
    { note: 38, velocity: 0.98, startBeat: 3.5, durationBeats: 0.45 },
  ];

  const out: DemoNoteEvent[] = [];
  for (let b = 0; b < bars; b++) {
    const src = b % 2 === 0 ? baseBar : highBar;
    const shift = b % 4 === 2 ? -2 : 0; // Bar 3 harmonic tension lift -> C/D feel
    for (const n of src) {
      out.push({
        note: n.note + (b === 3 && n.startBeat >= 2.0 ? 0 : shift === -2 && n.note === 38 ? 0 : 0),
        velocity: n.velocity,
        startBeat: b * 4 + n.startBeat,
        durationBeats: n.durationBeats,
      });
    }
  }
  return out;
}

// Build the 7-bar (28-beat) ALL-8 ENGINES SYMPHONIC FINALE tracks (beats 136..164)
function buildSymphonicFinaleTracks(startBeat: number, durationBeats: number): DemoContinuousTrack[] {
  // Chord progression across 7 bars (28 beats):
  // Bar 0-1: Dm9 | Bar 2-3: Bbmaj9 -> Cadd9 | Bar 4-5: Dm9 -> Gm9 | Bar 6: A7sus4 -> huge climax build
  const orbitalNotes: DemoNoteEvent[] = [];
  const leadRiff: Array<[number, number, number]> = [
    [0.0, 62, 0.85], [1.0, 65, 0.85], [2.0, 69, 0.9], [3.0, 74, 0.85],
    [4.0, 72, 0.9], [5.0, 69, 0.85], [6.0, 65, 0.9], [7.0, 64, 0.85],
    [8.0, 62, 0.85], [9.0, 69, 0.9], [10.0, 74, 0.9], [11.0, 77, 0.9],
    [12.0, 76, 0.9], [13.0, 74, 0.85], [14.0, 72, 0.9], [15.0, 69, 0.85],
    [16.0, 74, 0.9], [17.0, 72, 0.85], [18.0, 69, 0.9], [19.0, 74, 0.85],
    [20.0, 76, 0.9], [21.0, 77, 0.9], [22.0, 79, 0.9], [23.0, 81, 0.9],
    [24.0, 74, 0.45], [24.5, 76, 0.45], [25.0, 77, 0.45], [25.5, 79, 0.45],
    [26.0, 81, 0.9], [27.0, 86, 0.9],
  ];
  for (const [b, n, d] of leadRiff) {
    orbitalNotes.push({ note: n, velocity: 0.92, startBeat: b, durationBeats: d });
    orbitalNotes.push({ note: n - 12, velocity: 0.78, startBeat: b, durationBeats: d });
  }

  const kilnNotes: DemoNoteEvent[] = [];
  const bellHits: Array<[number, number]> = [
    [0, 74], [2, 81], [4, 77], [6, 76], [8, 74], [10, 79], [12, 76], [14, 81],
    [16, 86], [18, 81], [20, 84], [22, 81], [24, 86], [25, 84], [26, 86], [27, 88],
  ];
  for (const [b, n] of bellHits) {
    kilnNotes.push({ note: n, velocity: 0.88, startBeat: b, durationBeats: 1.8 });
  }

  const luthierNotes: DemoNoteEvent[] = [];
  const arpScale = [50, 57, 62, 65, 69, 74, 69, 65];
  for (let s = 0; s < durationBeats * 2; s++) {
    luthierNotes.push({
      note: arpScale[s % arpScale.length] + (s >= 32 ? 12 : 0),
      velocity: s % 4 === 0 ? 0.92 : 0.76,
      startBeat: s * 0.5,
      durationBeats: 0.85,
    });
  }

  const micaNotes: DemoNoteEvent[] = [
    { note: 50, velocity: 0.84, startBeat: 0, durationBeats: 13.8 },
    { note: 64, velocity: 0.86, startBeat: 0, durationBeats: 13.8 },
    { note: 69, velocity: 0.86, startBeat: 0, durationBeats: 13.8 },
    { note: 53, velocity: 0.86, startBeat: 14, durationBeats: 13.8 },
    { note: 64, velocity: 0.88, startBeat: 14, durationBeats: 13.8 },
    { note: 74, velocity: 0.9, startBeat: 14, durationBeats: 13.8 },
  ];

  const rosinNotes: DemoNoteEvent[] = [
    { note: 50, velocity: 0.88, startBeat: 0, durationBeats: 7.8 },
    { note: 62, velocity: 0.9, startBeat: 0, durationBeats: 7.8 },
    { note: 58, velocity: 0.88, startBeat: 8, durationBeats: 3.8 },
    { note: 65, velocity: 0.9, startBeat: 8, durationBeats: 3.8 },
    { note: 60, velocity: 0.9, startBeat: 12, durationBeats: 3.8 },
    { note: 67, velocity: 0.92, startBeat: 12, durationBeats: 3.8 },
    { note: 62, velocity: 0.94, startBeat: 16, durationBeats: 11.8 },
    { note: 74, velocity: 0.94, startBeat: 20, durationBeats: 7.8 },
  ];

  const choraleNotes: DemoNoteEvent[] = [
    // Massive sustained cathedral choir chords
    { note: 50, velocity: 0.88, startBeat: 0, durationBeats: 7.9 },
    { note: 57, velocity: 0.86, startBeat: 0, durationBeats: 7.9 },
    { note: 65, velocity: 0.9, startBeat: 0, durationBeats: 7.9 },
    { note: 46, velocity: 0.88, startBeat: 8, durationBeats: 3.9 },
    { note: 58, velocity: 0.86, startBeat: 8, durationBeats: 3.9 },
    { note: 62, velocity: 0.9, startBeat: 8, durationBeats: 3.9 },
    { note: 48, velocity: 0.88, startBeat: 12, durationBeats: 3.9 },
    { note: 60, velocity: 0.88, startBeat: 12, durationBeats: 3.9 },
    { note: 64, velocity: 0.92, startBeat: 12, durationBeats: 3.9 },
    { note: 50, velocity: 0.9, startBeat: 16, durationBeats: 7.9 },
    { note: 57, velocity: 0.88, startBeat: 16, durationBeats: 7.9 },
    { note: 69, velocity: 0.94, startBeat: 16, durationBeats: 7.9 },
    { note: 57, velocity: 0.92, startBeat: 24, durationBeats: 3.9 },
    { note: 64, velocity: 0.92, startBeat: 24, durationBeats: 3.9 },
    { note: 69, velocity: 0.95, startBeat: 24, durationBeats: 3.9 },
  ];

  return [
    {
      instrumentId: 'foundry',
      presetId: 'forge-electro',
      startBeat,
      durationBeats,
      gain: 0.68,
      notes: buildFoundryGroove(7, 'finale'),
      automations: [
        { paramId: 'drive', points: [{ beat: 0, value: 0.5 }, { beat: 28, value: 0.86 }] },
      ],
    },
    {
      instrumentId: 'basalt',
      presetId: 'acid-squelch',
      startBeat,
      durationBeats,
      gain: 0.56,
      notes: buildAcidLine(7),
      automations: [
        { paramId: 'cutoff', points: [{ beat: 0, value: 900 }, { beat: 16, value: 2800 }, { beat: 28, value: 4600 }] },
        { paramId: 'resonance', points: [{ beat: 0, value: 0.7 }, { beat: 28, value: 0.9 }] },
      ],
    },
    {
      instrumentId: 'orbital',
      presetId: 'titanium-lead',
      startBeat,
      durationBeats,
      gain: 0.58,
      notes: orbitalNotes,
      automations: [
        { paramId: 'morph', points: [{ beat: 0, value: 0.35 }, { beat: 14, value: 0.85 }, { beat: 28, value: 0.95 }] },
        { paramId: 'cutoff', points: [{ beat: 0, value: 2800 }, { beat: 28, value: 14000 }] },
      ],
    },
    {
      instrumentId: 'chorale',
      presetId: 'cathedral-aah',
      startBeat,
      durationBeats,
      gain: 0.54,
      notes: choraleNotes,
      automations: [
        { paramId: 'vowel', points: [{ beat: 0, value: 0.0 }, { beat: 10, value: 2.2 }, { beat: 20, value: 3.4 }, { beat: 28, value: 0.2 }] },
        { paramId: 'spread', points: [{ beat: 0, value: 0.72 }, { beat: 28, value: 0.96 }] },
      ],
    },
    {
      instrumentId: 'kiln',
      presetId: 'temple-bell',
      startBeat,
      durationBeats,
      gain: 0.44,
      notes: kilnNotes,
      automations: [
        { paramId: 'modIndex', points: [{ beat: 0, value: 0.48 }, { beat: 28, value: 0.78 }] },
      ],
    },
    {
      instrumentId: 'luthier',
      presetId: 'concert-harp',
      startBeat,
      durationBeats,
      gain: 0.42,
      notes: luthierNotes,
      automations: [
        { paramId: 'brightness', points: [{ beat: 0, value: 0.65 }, { beat: 28, value: 0.92 }] },
      ],
    },
    {
      instrumentId: 'mica',
      presetId: 'frozen-shimmer',
      startBeat,
      durationBeats,
      gain: 0.4,
      notes: micaNotes,
      automations: [
        { paramId: 'position', points: [{ beat: 0, value: 0.2 }, { beat: 28, value: 0.85 }] },
        { paramId: 'spray', points: [{ beat: 0, value: 0.4 }, { beat: 28, value: 0.82 }] },
      ],
    },
    {
      instrumentId: 'rosin',
      presetId: 'singing-glass',
      startBeat,
      durationBeats,
      gain: 0.48,
      notes: rosinNotes,
      automations: [
        { paramId: 'bowPressure', points: [{ beat: 0, value: 0.55 }, { beat: 28, value: 0.88 }] },
        { paramId: 'brightness', points: [{ beat: 0, value: 0.55 }, { beat: 28, value: 0.9 }] },
      ],
    },
  ];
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
  const FINALE_START = 136;
  const FINALE_BEATS = 28;
  const finaleTracks = buildSymphonicFinaleTracks(FINALE_START, FINALE_BEATS);

  const segments: DemoSegment[] = [
    // =========================================================================
    // ACT I — OPENING STUDIO RACK MENU (Beats 0..12 = 5.81 s)
    // Deep basalt sub + cathedral chorale swell + kiln bell chimes as cursor sweeps & clicks ORBITAL
    // =========================================================================
    makeSegment({
      id: 'menu-open-orbital',
      label: 'NBT VST PACK — Studio Rack Menu',
      eyebrow: 'ACT I // STUDIO RACK',
      subtitle: '8 ZERO-SAMPLE AUDIOWORKLET ENGINES · NANO BANANA 3 HARDWARE SKINS',
      view: 'gallery',
      instrumentId: 'orbital',
      presetId: 'nebula-pad',
      startBeat: 0,
      durationBeats: 12,
      heroGain: 0.82,
      notes: [
        { note: 38, velocity: 0.86, startBeat: 0.0, durationBeats: 11.6 },
        { note: 50, velocity: 0.84, startBeat: 0.0, durationBeats: 11.6 },
        { note: 57, velocity: 0.82, startBeat: 0.0, durationBeats: 11.6 },
        { note: 60, velocity: 0.84, startBeat: 0.5, durationBeats: 11.1 },
        { note: 64, velocity: 0.88, startBeat: 1.0, durationBeats: 10.6 },
        { note: 69, velocity: 0.9, startBeat: 5.0, durationBeats: 6.6 },
      ],
      backingLayers: [
        {
          instrumentId: 'basalt',
          presetId: 'basalt-sub',
          gain: 0.48,
          notes: [
            { note: 26, velocity: 0.9, startBeat: 0.0, durationBeats: 5.8 },
            { note: 26, velocity: 0.94, startBeat: 6.0, durationBeats: 5.6 },
          ],
          automations: [
            { paramId: 'cutoff', points: [{ beat: 0, value: 180 }, { beat: 12, value: 640 }] },
          ],
        },
        {
          instrumentId: 'kiln',
          presetId: 'temple-bell',
          gain: 0.46,
          notes: [
            { note: 74, velocity: 0.68, startBeat: 2.0, durationBeats: 2.4 },
            { note: 76, velocity: 0.72, startBeat: 4.5, durationBeats: 2.4 },
            { note: 79, velocity: 0.76, startBeat: 7.0, durationBeats: 2.4 },
            { note: 81, velocity: 0.86, startBeat: 9.2, durationBeats: 2.6 },
          ],
        },
      ],
      automations: [
        { paramId: 'cutoff', points: [{ beat: 0, value: 650 }, { beat: 7, value: 3200 }, { beat: 12, value: 7800 }] },
        { paramId: 'morph', points: [{ beat: 0, value: 0.14 }, { beat: 12, value: 0.72 }] },
      ],
      galleryCues: [
        { beat: 0.0, instrumentId: 'basalt' },
        { beat: 2.6, instrumentId: 'mica' },
        { beat: 5.0, instrumentId: 'luthier' },
        { beat: 7.4, instrumentId: 'kiln' },
        { beat: 9.6, instrumentId: 'orbital', clicking: true },
      ],
    }),

    // =========================================================================
    // 1. ORBITAL — Beats 12..28 (4 bars = 7.74 s)
    // =========================================================================
    makeSegment({
      id: 'seg-orbital',
      label: 'ORBITAL — Wavetable Synth',
      eyebrow: '01 // ORBITAL',
      subtitle: 'MORPHING WAVETABLE SYNTHESIZER · ANODIZED TITANIUM',
      view: 'instrument',
      instrumentId: 'orbital',
      presetId: 'cosmic-pluck',
      startBeat: 12,
      durationBeats: 16,
      impactCut: true,
      beatPunch: 0.25,
      notes: [
        // Bar 1: Dm9 cinematic ostinato
        { note: 50, velocity: 0.95, startBeat: 0.0, durationBeats: 1.75 },
        { note: 57, velocity: 0.86, startBeat: 0.0, durationBeats: 0.7 },
        { note: 60, velocity: 0.88, startBeat: 0.0, durationBeats: 0.7 },
        { note: 64, velocity: 0.92, startBeat: 0.0, durationBeats: 0.7 },
        { note: 65, velocity: 0.88, startBeat: 0.75, durationBeats: 0.65 },
        { note: 69, velocity: 0.92, startBeat: 1.5, durationBeats: 0.9 },
        { note: 72, velocity: 0.9, startBeat: 2.5, durationBeats: 0.65 },
        { note: 69, velocity: 0.84, startBeat: 3.25, durationBeats: 0.65 },

        // Bar 2: Bbmaj9 -> Cadd9 lift
        { note: 46, velocity: 0.95, startBeat: 4.0, durationBeats: 1.8 },
        { note: 58, velocity: 0.84, startBeat: 4.0, durationBeats: 1.5 },
        { note: 62, velocity: 0.88, startBeat: 4.0, durationBeats: 1.5 },
        { note: 65, velocity: 0.9, startBeat: 4.0, durationBeats: 1.5 },
        { note: 69, velocity: 0.92, startBeat: 4.75, durationBeats: 0.9 },
        { note: 48, velocity: 0.95, startBeat: 6.0, durationBeats: 1.8 },
        { note: 60, velocity: 0.86, startBeat: 6.0, durationBeats: 1.7 },
        { note: 64, velocity: 0.9, startBeat: 6.0, durationBeats: 1.7 },
        { note: 67, velocity: 0.92, startBeat: 6.5, durationBeats: 1.2 },
        { note: 74, velocity: 0.95, startBeat: 7.0, durationBeats: 0.9 },

        // Bar 3: High shimmer bloom
        { note: 50, velocity: 0.96, startBeat: 8.0, durationBeats: 1.8 },
        { note: 62, velocity: 0.9, startBeat: 8.0, durationBeats: 0.8 },
        { note: 65, velocity: 0.92, startBeat: 8.5, durationBeats: 0.7 },
        { note: 69, velocity: 0.94, startBeat: 9.0, durationBeats: 0.85 },
        { note: 72, velocity: 0.94, startBeat: 9.75, durationBeats: 0.9 },
        { note: 74, velocity: 0.96, startBeat: 10.5, durationBeats: 1.2 },
        { note: 72, velocity: 0.88, startBeat: 11.5, durationBeats: 0.45 },

        // Bar 4: Gm9 -> A7sus4
        { note: 43, velocity: 0.94, startBeat: 12.0, durationBeats: 1.9 },
        { note: 58, velocity: 0.86, startBeat: 12.0, durationBeats: 1.8 },
        { note: 62, velocity: 0.88, startBeat: 12.0, durationBeats: 1.8 },
        { note: 65, velocity: 0.9, startBeat: 12.5, durationBeats: 1.4 },
        { note: 45, velocity: 0.95, startBeat: 14.0, durationBeats: 1.9 },
        { note: 57, velocity: 0.88, startBeat: 14.0, durationBeats: 1.8 },
        { note: 64, velocity: 0.92, startBeat: 14.0, durationBeats: 1.8 },
        { note: 69, velocity: 0.94, startBeat: 14.75, durationBeats: 1.1 },
      ],
      backingLayers: [
        {
          instrumentId: 'basalt',
          presetId: 'basalt-sub',
          gain: 0.42,
          notes: [
            { note: 38, velocity: 0.88, startBeat: 8.0, durationBeats: 3.8 },
            { note: 31, velocity: 0.86, startBeat: 12.0, durationBeats: 1.9 },
            { note: 33, velocity: 0.88, startBeat: 14.0, durationBeats: 1.9 },
          ],
          automations: [{ paramId: 'cutoff', points: [{ beat: 8, value: 300 }, { beat: 16, value: 520 }] }],
        },
      ],
      automations: [
        { paramId: 'morph', points: [{ beat: 0, value: 0.14 }, { beat: 6, value: 0.72 }, { beat: 11, value: 0.35 }, { beat: 15.8, value: 0.92 }] },
        { paramId: 'cutoff', points: [{ beat: 0, value: 1800 }, { beat: 7, value: 9600 }, { beat: 12, value: 14200 }, { beat: 16, value: 6200 }] },
        { paramId: 'unison', points: [{ beat: 0, value: 0.35 }, { beat: 10, value: 0.88 }, { beat: 16, value: 0.65 }] },
      ],
    }),

    // =========================================================================
    // 2. LUTHIER — Beats 28..40 (3 bars = 5.81 s) — Intimate acoustic breath
    // =========================================================================
    makeSegment({
      id: 'seg-luthier',
      label: 'LUTHIER — Plucked String',
      eyebrow: '02 // LUTHIER',
      subtitle: 'PHYSICAL-MODEL WAVEGUIDE STRING · WALNUT & AGED BRASS',
      view: 'instrument',
      instrumentId: 'luthier',
      presetId: 'walnut-acoustic',
      startBeat: 28,
      durationBeats: 12,
      notes: [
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
        { note: 60, velocity: 0.88, startBeat: 7.0, durationBeats: 1.1 },
        { note: 64, velocity: 0.92, startBeat: 7.5, durationBeats: 0.9 },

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
        { paramId: 'brightness', points: [{ beat: 0, value: 0.54 }, { beat: 12, value: 0.88 }] },
        { paramId: 'body', points: [{ beat: 0, value: 0.78 }, { beat: 12, value: 0.52 }] },
      ],
    }),

    // =========================================================================
    // ACT II — RACK MENU -> KILN (Beats 40..44 = 1.94 s)
    // =========================================================================
    makeSegment({
      id: 'menu-select-kiln',
      label: 'Rack Menu → Select KILN',
      eyebrow: 'ACT II // THE BUILD',
      subtitle: 'SELECTING KILN FROM THE STUDIO RACK',
      view: 'gallery',
      instrumentId: 'kiln',
      presetId: 'temple-bell',
      startBeat: 40,
      durationBeats: 4,
      notes: [
        { note: 69, velocity: 0.86, startBeat: 0.0, durationBeats: 3.8 },
        { note: 74, velocity: 0.84, startBeat: 1.0, durationBeats: 2.8 },
        { note: 76, velocity: 0.9, startBeat: 2.25, durationBeats: 1.6 },
      ],
      automations: [{ paramId: 'modIndex', points: [{ beat: 0, value: 0.42 }, { beat: 4, value: 0.68 }] }],
      galleryCues: [
        { beat: 0.0, instrumentId: 'luthier' },
        { beat: 1.6, instrumentId: 'kiln', clicking: true },
      ],
    }),

    // =========================================================================
    // 3. KILN — Beats 44..56 (3 bars = 5.81 s) — FM E-Piano + gentle hat tick
    // =========================================================================
    makeSegment({
      id: 'seg-kiln',
      label: 'KILN — 4-Op FM Synth',
      eyebrow: '03 // KILN',
      subtitle: '4-OPERATOR FM SYNTHESIZER · STONEWARE CERAMIC & BRASS',
      view: 'instrument',
      instrumentId: 'kiln',
      presetId: 'kiln-rhodes',
      startBeat: 44,
      durationBeats: 12,
      impactCut: true,
      notes: [
        { note: 50, velocity: 0.84, startBeat: 0.0, durationBeats: 3.6 },
        { note: 57, velocity: 0.76, startBeat: 0.06, durationBeats: 3.5 },
        { note: 60, velocity: 0.8, startBeat: 0.12, durationBeats: 3.4 },
        { note: 64, velocity: 0.88, startBeat: 0.18, durationBeats: 3.3 },
        { note: 69, velocity: 0.9, startBeat: 1.5, durationBeats: 1.1 },
        { note: 67, velocity: 0.82, startBeat: 2.75, durationBeats: 0.9 },

        { note: 55, velocity: 0.86, startBeat: 4.0, durationBeats: 1.9 },
        { note: 58, velocity: 0.78, startBeat: 4.05, durationBeats: 1.85 },
        { note: 62, velocity: 0.82, startBeat: 4.1, durationBeats: 1.8 },
        { note: 65, velocity: 0.88, startBeat: 4.15, durationBeats: 1.75 },
        { note: 48, velocity: 0.86, startBeat: 6.0, durationBeats: 1.9 },
        { note: 58, velocity: 0.8, startBeat: 6.05, durationBeats: 1.85 },
        { note: 64, velocity: 0.84, startBeat: 6.1, durationBeats: 1.8 },
        { note: 69, velocity: 0.9, startBeat: 6.75, durationBeats: 1.1 },

        { note: 53, velocity: 0.86, startBeat: 8.0, durationBeats: 1.9 },
        { note: 60, velocity: 0.8, startBeat: 8.05, durationBeats: 1.85 },
        { note: 64, velocity: 0.86, startBeat: 8.1, durationBeats: 1.8 },
        { note: 67, velocity: 0.88, startBeat: 8.15, durationBeats: 1.75 },
        { note: 57, velocity: 0.88, startBeat: 10.0, durationBeats: 1.85 },
        { note: 61, velocity: 0.8, startBeat: 10.05, durationBeats: 1.8 },
        { note: 65, velocity: 0.86, startBeat: 10.1, durationBeats: 1.75 },
        { note: 72, velocity: 0.94, startBeat: 10.75, durationBeats: 1.15 },
      ],
      backingLayers: [
        {
          instrumentId: 'foundry',
          presetId: 'minimal-pulse',
          gain: 0.42,
          notes: buildFoundryGroove(2, 'tick').map((n) => ({ ...n, startBeat: n.startBeat + 4 })),
        },
      ],
      automations: [
        { paramId: 'modIndex', points: [{ beat: 0, value: 0.34 }, { beat: 6, value: 0.74 }, { beat: 12, value: 0.56 }] },
        { paramId: 'chorus', points: [{ beat: 0, value: 0.28 }, { beat: 12, value: 0.76 }] },
        { paramId: 'brightness', points: [{ beat: 0, value: 0.52 }, { beat: 8, value: 0.88 }] },
      ],
    }),

    // =========================================================================
    // 4. MICA — Beats 56..68 (3 bars = 5.81 s) — Granular Cloud + Pulse
    // =========================================================================
    makeSegment({
      id: 'seg-mica',
      label: 'MICA — Granular Synth',
      eyebrow: '04 // MICA',
      subtitle: 'SYNTHESIZED GRANULAR CLOUD ENGINE · FROSTED DICHROIC GLASS',
      view: 'instrument',
      instrumentId: 'mica',
      presetId: 'crystalline-cloud',
      startBeat: 56,
      durationBeats: 12,
      notes: [
        { note: 50, velocity: 0.86, startBeat: 0.0, durationBeats: 3.9 },
        { note: 57, velocity: 0.82, startBeat: 0.0, durationBeats: 3.9 },
        { note: 64, velocity: 0.88, startBeat: 0.25, durationBeats: 3.65 },
        { note: 69, velocity: 0.85, startBeat: 0.75, durationBeats: 3.15 },

        { note: 53, velocity: 0.88, startBeat: 4.0, durationBeats: 3.9 },
        { note: 60, velocity: 0.84, startBeat: 4.0, durationBeats: 3.9 },
        { note: 64, velocity: 0.9, startBeat: 4.25, durationBeats: 3.65 },
        { note: 72, velocity: 0.88, startBeat: 5.0, durationBeats: 2.9 },

        { note: 57, velocity: 0.9, startBeat: 8.0, durationBeats: 3.9 },
        { note: 64, velocity: 0.88, startBeat: 8.0, durationBeats: 3.9 },
        { note: 67, velocity: 0.88, startBeat: 8.25, durationBeats: 3.65 },
        { note: 71, velocity: 0.92, startBeat: 8.75, durationBeats: 3.15 },
      ],
      backingLayers: [
        {
          instrumentId: 'foundry',
          presetId: 'minimal-pulse',
          gain: 0.45,
          notes: buildFoundryGroove(3, 'tick'),
        },
      ],
      automations: [
        { paramId: 'position', points: [{ beat: 0, value: 0.14 }, { beat: 8, value: 0.84 }, { beat: 12, value: 0.48 }] },
        { paramId: 'spray', points: [{ beat: 0, value: 0.22 }, { beat: 6, value: 0.78 }, { beat: 12, value: 0.55 }] },
        { paramId: 'reverse', points: [{ beat: 0, value: 0.12 }, { beat: 7, value: 0.84 }, { beat: 12, value: 0.45 }] },
        { paramId: 'density', points: [{ beat: 0, value: 14 }, { beat: 9, value: 38 }] },
        { paramId: 'freeze', points: [{ beat: 0, value: 0 }, { beat: 8.0, value: 1 }, { beat: 11.2, value: 0 }] },
      ],
    }),

    // =========================================================================
    // 5. ROSIN — Beats 68..80 (3 bars = 5.81 s) — Soaring Dramatic Bowed Cello
    // =========================================================================
    makeSegment({
      id: 'seg-rosin',
      label: 'ROSIN — Bowed / Modal Synth',
      eyebrow: '05 // ROSIN',
      subtitle: 'BOWED MODAL RESONATOR · BURGUNDY URUSHI LACQUER',
      view: 'instrument',
      instrumentId: 'rosin',
      presetId: 'amber-cello',
      startBeat: 68,
      durationBeats: 12,
      notes: [
        { note: 38, velocity: 0.9, startBeat: 0.0, durationBeats: 11.7 },
        { note: 50, velocity: 0.9, startBeat: 0.0, durationBeats: 1.9 },
        { note: 57, velocity: 0.92, startBeat: 1.9, durationBeats: 2.0 },
        { note: 60, velocity: 0.94, startBeat: 3.9, durationBeats: 1.3 },
        { note: 62, velocity: 0.96, startBeat: 5.2, durationBeats: 1.6 },
        { note: 65, velocity: 0.96, startBeat: 6.8, durationBeats: 1.2 },
        { note: 69, velocity: 0.98, startBeat: 8.0, durationBeats: 2.0 },
        { note: 67, velocity: 0.94, startBeat: 10.0, durationBeats: 1.0 },
        { note: 65, velocity: 0.96, startBeat: 11.0, durationBeats: 0.9 },
      ],
      automations: [
        { paramId: 'bowPressure', points: [{ beat: 0, value: 0.48 }, { beat: 6, value: 0.88 }, { beat: 12, value: 0.72 }] },
        { paramId: 'brightness', points: [{ beat: 0, value: 0.46 }, { beat: 10, value: 0.9 }] },
        { paramId: 'vibrato', points: [{ beat: 0, value: 0.22 }, { beat: 9, value: 0.76 }] },
        { paramId: 'inharmonicity', points: [{ beat: 0, value: 0.1 }, { beat: 11, value: 0.44 }] },
      ],
    }),

    // =========================================================================
    // ACT III — RACK MENU -> FOUNDRY DROP BUILD (Beats 80..84 = 1.94 s)
    // =========================================================================
    makeSegment({
      id: 'menu-select-foundry',
      label: 'Rack Menu → Select FOUNDRY',
      eyebrow: 'ACT III // THE DROP',
      subtitle: 'ENGAGING FOUNDRY + FULL-PACK LAYERING',
      view: 'gallery',
      instrumentId: 'foundry',
      presetId: 'forge-electro',
      startBeat: 80,
      durationBeats: 4,
      notes: [
        { note: 36, velocity: 0.96, startBeat: 0.0, durationBeats: 0.25 },
        { note: 45, velocity: 0.82, startBeat: 0.75, durationBeats: 0.25 },
        { note: 45, velocity: 0.88, startBeat: 1.25, durationBeats: 0.25 },
        { note: 38, velocity: 0.86, startBeat: 1.75, durationBeats: 0.22 },
        { note: 38, velocity: 0.9, startBeat: 2.25, durationBeats: 0.22 },
        { note: 38, velocity: 0.94, startBeat: 2.75, durationBeats: 0.2 },
        { note: 38, velocity: 0.98, startBeat: 3.0, durationBeats: 0.2 },
        { note: 38, velocity: 1.0, startBeat: 3.25, durationBeats: 0.2 },
        { note: 39, velocity: 0.98, startBeat: 3.5, durationBeats: 0.22 },
        { note: 46, velocity: 0.95, startBeat: 3.75, durationBeats: 0.22 },
      ],
      backingLayers: [
        {
          instrumentId: 'basalt',
          presetId: 'acid-squelch',
          gain: 0.52,
          notes: [{ note: 38, velocity: 0.96, startBeat: 0.0, durationBeats: 3.85 }],
          automations: [
            { paramId: 'cutoff', points: [{ beat: 0, value: 180 }, { beat: 4, value: 2600 }] },
            { paramId: 'resonance', points: [{ beat: 0, value: 0.5 }, { beat: 4, value: 0.85 }] },
          ],
        },
      ],
      automations: [{ paramId: 'drive', points: [{ beat: 0, value: 0.28 }, { beat: 4, value: 0.76 }] }],
      galleryCues: [
        { beat: 0.0, instrumentId: 'rosin' },
        { beat: 1.6, instrumentId: 'foundry', clicking: true },
      ],
    }),

    // =========================================================================
    // 6. FOUNDRY — Beats 84..100 (4 bars = 7.74 s) — MASSIVE DROP + SUB BASS
    // =========================================================================
    makeSegment({
      id: 'seg-foundry',
      label: 'FOUNDRY — Drum Machine',
      eyebrow: '06 // FOUNDRY',
      subtitle: '8-VOICE SYNTHESIZED DRUM MACHINE · CAST CONCRETE',
      view: 'instrument',
      instrumentId: 'foundry',
      presetId: 'forge-electro',
      startBeat: 84,
      durationBeats: 16,
      impactCut: true,
      beatPunch: 0.85,
      notes: buildFoundryGroove(4, 'hero'),
      backingLayers: [
        {
          instrumentId: 'basalt',
          presetId: 'basalt-sub',
          gain: 0.56,
          notes: [
            { note: 38, velocity: 0.94, startBeat: 0.0, durationBeats: 1.8 },
            { note: 38, velocity: 0.88, startBeat: 2.0, durationBeats: 1.8 },
            { note: 34, velocity: 0.92, startBeat: 4.0, durationBeats: 1.8 },
            { note: 36, velocity: 0.92, startBeat: 6.0, durationBeats: 1.8 },
            { note: 38, velocity: 0.96, startBeat: 8.0, durationBeats: 1.8 },
            { note: 41, velocity: 0.92, startBeat: 10.0, durationBeats: 1.8 },
            { note: 36, velocity: 0.94, startBeat: 12.0, durationBeats: 1.8 },
            { note: 33, velocity: 0.94, startBeat: 14.0, durationBeats: 1.8 },
          ],
          automations: [{ paramId: 'cutoff', points: [{ beat: 0, value: 360 }, { beat: 16, value: 780 }] }],
        },
      ],
      automations: [
        { paramId: 'drive', points: [{ beat: 0, value: 0.34 }, { beat: 8, value: 0.84 }, { beat: 13, value: 0.48 }, { beat: 16, value: 0.78 }] },
        { paramId: 'hatDecay', points: [{ beat: 0, value: 0.08 }, { beat: 6, value: 0.26 }, { beat: 12, value: 0.1 }, { beat: 16, value: 0.22 }] },
        { paramId: 'kickTune', points: [{ beat: 0, value: 0 }, { beat: 8, value: -3 }, { beat: 16, value: 2 }] },
        { paramId: 'snareSnap', points: [{ beat: 0, value: 0.6 }, { beat: 12, value: 0.95 }] },
      ],
    }),

    // =========================================================================
    // 7. CHORALE — Beats 100..116 (4 bars = 7.74 s) — EPIC CHOIR + DRUMS + SUB!!
    // =========================================================================
    makeSegment({
      id: 'seg-chorale',
      label: 'CHORALE — Vocal Formant Synth',
      eyebrow: '07 // CHORALE',
      subtitle: 'VOCAL FORMANT CHOIR · CREAM BAKELITE & GILDED BRASS',
      view: 'instrument',
      instrumentId: 'chorale',
      presetId: 'cathedral-aah',
      startBeat: 100,
      durationBeats: 16,
      impactCut: true,
      beatPunch: 0.65,
      notes: [
        // Bar 1: Monumental Dm cathedral choir
        { note: 50, velocity: 0.9, startBeat: 0.0, durationBeats: 3.9 },
        { note: 57, velocity: 0.88, startBeat: 0.0, durationBeats: 3.9 },
        { note: 65, velocity: 0.92, startBeat: 0.0, durationBeats: 3.9 },

        // Bar 2: Bb -> C trailer swell
        { note: 46, velocity: 0.9, startBeat: 4.0, durationBeats: 1.95 },
        { note: 58, velocity: 0.88, startBeat: 4.0, durationBeats: 1.95 },
        { note: 62, velocity: 0.92, startBeat: 4.0, durationBeats: 1.95 },
        { note: 48, velocity: 0.9, startBeat: 6.0, durationBeats: 1.95 },
        { note: 60, velocity: 0.88, startBeat: 6.0, durationBeats: 1.95 },
        { note: 64, velocity: 0.94, startBeat: 6.0, durationBeats: 1.95 },

        // Bar 3: Dm9 wide voicing
        { note: 50, velocity: 0.92, startBeat: 8.0, durationBeats: 3.9 },
        { note: 57, velocity: 0.9, startBeat: 8.0, durationBeats: 3.9 },
        { note: 64, velocity: 0.92, startBeat: 8.0, durationBeats: 3.9 },
        { note: 69, velocity: 0.96, startBeat: 8.25, durationBeats: 3.65 },

        // Bar 4: Gm9 -> A7sus4 soaring peak
        { note: 43, velocity: 0.9, startBeat: 12.0, durationBeats: 1.95 },
        { note: 58, velocity: 0.9, startBeat: 12.0, durationBeats: 1.95 },
        { note: 62, velocity: 0.92, startBeat: 12.0, durationBeats: 1.95 },
        { note: 45, velocity: 0.92, startBeat: 14.0, durationBeats: 1.95 },
        { note: 57, velocity: 0.92, startBeat: 14.0, durationBeats: 1.95 },
        { note: 69, velocity: 0.96, startBeat: 14.0, durationBeats: 1.95 },
      ],
      backingLayers: [
        {
          instrumentId: 'foundry',
          presetId: 'sub-industrial',
          gain: 0.62,
          notes: buildFoundryGroove(4, 'cinematic'),
        },
        {
          instrumentId: 'basalt',
          presetId: 'basalt-sub',
          gain: 0.48,
          notes: [
            { note: 38, velocity: 0.9, startBeat: 0, durationBeats: 3.9 },
            { note: 34, velocity: 0.9, startBeat: 4, durationBeats: 1.95 },
            { note: 36, velocity: 0.9, startBeat: 6, durationBeats: 1.95 },
            { note: 38, velocity: 0.94, startBeat: 8, durationBeats: 3.9 },
            { note: 31, velocity: 0.9, startBeat: 12, durationBeats: 1.95 },
            { note: 33, velocity: 0.94, startBeat: 14, durationBeats: 1.95 },
          ],
        },
      ],
      automations: [
        { paramId: 'vowel', points: [{ beat: 0, value: 0.0 }, { beat: 4.0, value: 1.0 }, { beat: 8.0, value: 2.0 }, { beat: 12.0, value: 3.0 }, { beat: 15.8, value: 4.0 }] },
        { paramId: 'formantShift', points: [{ beat: 0, value: -2.5 }, { beat: 8, value: 3.5 }, { beat: 16, value: 1.0 }] },
        { paramId: 'spread', points: [{ beat: 0, value: 0.6 }, { beat: 16, value: 0.96 }] },
      ],
    }),

    // =========================================================================
    // RACK MENU -> BASALT (Beats 116..120 = 1.94 s)
    // =========================================================================
    makeSegment({
      id: 'menu-select-basalt',
      label: 'Rack Menu → Select BASALT',
      eyebrow: 'RACK SELECT // BASALT',
      subtitle: 'ENTERING 303 LADDER ACID OVERDRIVE',
      view: 'gallery',
      instrumentId: 'basalt',
      presetId: 'acid-squelch',
      startBeat: 116,
      durationBeats: 4,
      notes: [
        { note: 38, velocity: 0.92, startBeat: 0.0, durationBeats: 0.75 },
        { note: 38, velocity: 0.94, startBeat: 1.0, durationBeats: 0.75 },
        { note: 45, velocity: 0.96, startBeat: 2.0, durationBeats: 0.8 },
        { note: 50, velocity: 0.98, startBeat: 3.0, durationBeats: 0.92 },
      ],
      backingLayers: [
        {
          instrumentId: 'foundry',
          presetId: 'forge-electro',
          gain: 0.65,
          notes: [
            { note: 36, velocity: 1.0, startBeat: 0.0, durationBeats: 0.2 },
            { note: 38, velocity: 0.92, startBeat: 2.0, durationBeats: 0.2 },
            { note: 38, velocity: 0.95, startBeat: 2.5, durationBeats: 0.2 },
            { note: 38, velocity: 0.98, startBeat: 3.0, durationBeats: 0.2 },
            { note: 38, velocity: 1.0, startBeat: 3.25, durationBeats: 0.2 },
            { note: 39, velocity: 0.96, startBeat: 3.5, durationBeats: 0.2 },
            { note: 46, velocity: 0.95, startBeat: 3.75, durationBeats: 0.22 },
          ],
        },
      ],
      automations: [
        { paramId: 'cutoff', points: [{ beat: 0, value: 260 }, { beat: 4, value: 2400 }] },
        { paramId: 'resonance', points: [{ beat: 0, value: 0.58 }, { beat: 4, value: 0.88 }] },
      ],
      galleryCues: [
        { beat: 0.0, instrumentId: 'chorale' },
        { beat: 1.6, instrumentId: 'basalt', clicking: true },
      ],
    }),

    // =========================================================================
    // 8. BASALT — Beats 120..136 (4 bars = 7.74 s) — 303 ACID + FULL DRUMS!
    // =========================================================================
    makeSegment({
      id: 'seg-basalt',
      label: 'BASALT — Mono Acid Bass',
      eyebrow: '08 // BASALT',
      subtitle: 'MONOPHONIC 4-POLE LADDER ACID BASS · MATTE BASALT CRT',
      view: 'instrument',
      instrumentId: 'basalt',
      presetId: 'acid-squelch',
      startBeat: 120,
      durationBeats: 16,
      impactCut: true,
      beatPunch: 0.9,
      notes: buildAcidLine(4),
      backingLayers: [
        {
          instrumentId: 'foundry',
          presetId: 'iron-break',
          gain: 0.66,
          notes: buildFoundryGroove(4, 'hero'),
        },
      ],
      automations: [
        { paramId: 'cutoff', points: [{ beat: 0, value: 420 }, { beat: 6, value: 2200 }, { beat: 10, value: 1200 }, { beat: 15.4, value: 4600 }] },
        { paramId: 'resonance', points: [{ beat: 0, value: 0.66 }, { beat: 8, value: 0.9 }, { beat: 16, value: 0.93 }] },
        { paramId: 'drive', points: [{ beat: 0, value: 0.42 }, { beat: 14, value: 0.88 }] },
        { paramId: 'envMod', points: [{ beat: 0, value: 0.62 }, { beat: 12, value: 0.94 }] },
      ],
    }),

    // =========================================================================
    // GRAND SYMPHONIC FINALE — Beats 136..164 (7 bars = 13.55 s)
    // ALL 8 AUDIO WORKLETS PLAYING SIMULTANEOUSLY via finaleTracks!
    // Visual pacing accelerates: 8 x 2-beat -> 8 x 1-beat -> 8 x 0.5-beat cuts!
    // =========================================================================
    ...(['orbital', 'foundry', 'kiln', 'basalt', 'luthier', 'rosin', 'mica', 'chorale'] as InstrumentId[]).map((id, i) =>
      makeSegment({
        id: `finale-2b-${i + 1}-${id}`,
        label: INSTRUMENTS[id].name,
        eyebrow: i === 0 ? 'FINALE // ALL 8 ENGINES LIVE' : undefined,
        subtitle: i === 0 ? 'ALL 8 AUDIOWORKLETS SYMPHONICALLY LAYERED IN REAL TIME' : undefined,
        view: 'instrument',
        instrumentId: id,
        presetId: finaleTracks.find((t) => t.instrumentId === id)!.presetId,
        startBeat: FINALE_START + i * 2,
        durationBeats: 2,
        useFinaleTrack: true,
        impactCut: true,
        beatPunch: 1.0,
        notes: [],
        automations: [],
      })
    ),
    ...(['orbital', 'kiln', 'luthier', 'mica', 'foundry', 'rosin', 'chorale', 'basalt'] as InstrumentId[]).map((id, i) =>
      makeSegment({
        id: `finale-1b-${i + 1}-${id}`,
        label: INSTRUMENTS[id].name,
        view: 'instrument',
        instrumentId: id,
        presetId: finaleTracks.find((t) => t.instrumentId === id)!.presetId,
        startBeat: FINALE_START + 16 + i * 1,
        durationBeats: 1,
        useFinaleTrack: true,
        impactCut: true,
        beatPunch: 1.0,
        notes: [],
        automations: [],
      })
    ),
    ...(['orbital', 'foundry', 'kiln', 'basalt', 'luthier', 'rosin', 'mica', 'chorale'] as InstrumentId[]).map((id, i) =>
      makeSegment({
        id: `finale-half-${i + 1}-${id}`,
        label: INSTRUMENTS[id].name,
        view: 'instrument',
        instrumentId: id,
        presetId: finaleTracks.find((t) => t.instrumentId === id)!.presetId,
        startBeat: FINALE_START + 24 + i * 0.5,
        durationBeats: 0.5,
        useFinaleTrack: true,
        impactCut: true,
        beatPunch: 1.0,
        notes: [],
        automations: [],
      })
    ),

    // =========================================================================
    // CINEMATIC END CARD — Beats 164..174 (2.5 bars = 4.84 s)
    // Massive impact hit + cathedral ORBITAL + CHORALE + KILN bell resolving tail!
    // =========================================================================
    makeSegment({
      id: 'seg-endcard',
      label: 'NBT VST PACK — 8 Real DSP Instruments',
      view: 'endcard',
      instrumentId: 'orbital',
      presetId: 'nebula-pad',
      startBeat: 164,
      durationBeats: 10,
      impactCut: true,
      heroGain: 0.86,
      notes: [
        { note: 38, velocity: 0.92, startBeat: 0.0, durationBeats: 6.5 },
        { note: 50, velocity: 0.88, startBeat: 0.0, durationBeats: 6.5 },
        { note: 57, velocity: 0.86, startBeat: 0.0, durationBeats: 6.5 },
        { note: 64, velocity: 0.9, startBeat: 0.0, durationBeats: 6.5 },
        { note: 69, velocity: 0.92, startBeat: 0.0, durationBeats: 6.5 },
      ],
      backingLayers: [
        {
          instrumentId: 'foundry',
          presetId: 'sub-industrial',
          gain: 0.82,
          notes: [
            { note: 36, velocity: 1.0, startBeat: 0.0, durationBeats: 0.5 },
            { note: 46, velocity: 0.8, startBeat: 0.0, durationBeats: 0.6 },
          ],
        },
        {
          instrumentId: 'basalt',
          presetId: 'basalt-sub',
          gain: 0.55,
          notes: [{ note: 26, velocity: 0.96, startBeat: 0.0, durationBeats: 4.5 }],
          automations: [{ paramId: 'cutoff', points: [{ beat: 0, value: 700 }, { beat: 5, value: 120 }] }],
        },
        {
          instrumentId: 'chorale',
          presetId: 'cathedral-aah',
          gain: 0.56,
          notes: [
            { note: 50, velocity: 0.86, startBeat: 0.0, durationBeats: 6.2 },
            { note: 57, velocity: 0.84, startBeat: 0.0, durationBeats: 6.2 },
            { note: 69, velocity: 0.88, startBeat: 0.0, durationBeats: 6.2 },
          ],
          automations: [{ paramId: 'vowel', points: [{ beat: 0, value: 0.0 }, { beat: 6, value: 3.2 }] }],
        },
        {
          instrumentId: 'kiln',
          presetId: 'temple-bell',
          gain: 0.52,
          notes: [
            { note: 74, velocity: 0.86, startBeat: 0.0, durationBeats: 4.8 },
            { note: 81, velocity: 0.76, startBeat: 0.75, durationBeats: 4.2 },
          ],
        },
      ],
      automations: [
        { paramId: 'cutoff', points: [{ beat: 0, value: 7200 }, { beat: 5, value: 2200 }, { beat: 10, value: 550 }] },
        { paramId: 'space', points: [{ beat: 0, value: 0.72 }, { beat: 10, value: 0.9 }] },
      ],
    }),
  ];

  const totalBeats = 174; // 43.5 bars at 124 BPM = 84.194 s
  return {
    bpm: BPM,
    beatSec: BEAT_SEC,
    totalBeats,
    durationSec: totalBeats * BEAT_SEC,
    segments,
    finaleTracks,
  };
}

export const DEFAULT_DEMO_TIMELINE: DemoTimeline = buildDefaultDemoTimeline();

function evaluateCamera(
  seg: DemoSegment,
  localBeat: number,
  t: number,
  durationSec: number,
  galleryHighlight: GalleryDemoHighlight | null
): CinemaCameraState {
  const accentColor = INSTRUMENTS[seg.instrumentId]?.accentColor ?? '#38e8ff';
  const prog = clamp01(localBeat / Math.max(0.001, seg.durationBeats));
  const localSec = localBeat * BEAT_SEC;

  // Opening fade-in from black (0..0.9s) and closing fade-out to black (final 1.4s)
  const fadeIn = t < 0.9 ? 1 - easeInOut(t / 0.9) : 0;
  const fadeOut = t > durationSec - 1.45 ? easeInOut((t - (durationSec - 1.45)) / 1.45) : 0;
  const fadeBlack = Math.max(fadeIn, fadeOut);

  // Brief crisp optical flash right on major impact cuts (first 80ms)
  const flashWhite =
    seg.impactCut && localSec < 0.095 ? (1 - localSec / 0.095) * (seg.useFinaleTrack ? 0.14 : 0.1) : 0;

  // Beat-synced subtle punch-zoom on kicks during Act III & Finale
  const beatFrac = localBeat - Math.floor(localBeat);
  const punchStrength = seg.beatPunch ?? 0;
  const beatImpulse = punchStrength > 0 ? Math.exp(-beatFrac * 7.5) * punchStrength : 0;

  let scale = 1.0 + prog * 0.032 + beatImpulse * 0.018;
  let tx = 0;
  let ty = 0;
  let rotX = Math.sin(t * 0.42) * 0.55;
  let rotY = Math.cos(t * 0.35) * 0.95;

  // Gallery Rack Menu: slow studio push-in, then dramatic dive-zoom into the clicked instrument card!
  if (seg.view === 'gallery' && seg.galleryCues && seg.galleryCues.length > 0) {
    const finalCue = seg.galleryCues[seg.galleryCues.length - 1];
    const targetPos = GALLERY_CARD_POS[finalCue.instrumentId];
    const diveStart = Math.max(0, seg.durationBeats - 0.65);
    if (localBeat >= diveStart) {
      const diveT = easeInOut((localBeat - diveStart) / Math.max(0.1, seg.durationBeats - diveStart));
      scale = 1.02 + diveT * 0.28;
      // Pan smoothly toward the clicked card center
      tx = ((50 - targetPos.x) / 100) * 1920 * diveT * 0.32;
      ty = ((50 - targetPos.y) / 100) * 1080 * diveT * 0.32;
      rotX *= 1 - diveT;
      rotY *= 1 - diveT;
    } else {
      scale = 1.0 + prog * 0.028;
      if (galleryHighlight) {
        rotY = ((galleryHighlight.cursorX - 50) / 50) * 1.15;
        rotX = ((50 - galleryHighlight.cursorY) / 50) * 0.7;
      }
    }
  } else if (seg.view === 'endcard') {
    // Majestic slow pull-back settling on the sculpted studio hardware end card
    scale = 1.06 - easeInOut(prog) * 0.06;
    rotX = 0;
    rotY = 0;
  } else if (seg.useFinaleTrack) {
    // High-energy subtle camera tilt alternating per rapid cut
    const dir = (seg.startBeat * 2) % 2 === 0 ? 1 : -1;
    scale = 1.015 + beatImpulse * 0.024;
    rotY = dir * 1.1;
    rotX = 0.4;
  }

  return {
    scale,
    tx,
    ty,
    rotX,
    rotY,
    fadeBlack,
    flashWhite,
    vignette: seg.view === 'endcard' ? 0.35 : 0.48,
    accentGlow: beatImpulse * 0.75,
    accentColor,
  };
}

function evaluateBanner(seg: DemoSegment, localBeat: number): CinemaBannerState | null {
  if (!seg.eyebrow || !seg.subtitle) return null;
  const localSec = localBeat * BEAT_SEC;
  const maxShow = Math.min(seg.durationBeats * BEAT_SEC - 0.2, 2.75);
  if (localSec < 0.06 || localSec > maxShow) return null;

  let opacity = 1;
  let offsetY = 0;
  if (localSec < 0.42) {
    const p = easeInOut((localSec - 0.06) / 0.36);
    opacity = p;
    offsetY = (1 - p) * 16;
  } else if (localSec > maxShow - 0.45) {
    const p = easeInOut((maxShow - localSec) / 0.45);
    opacity = p;
    offsetY = (1 - p) * -10;
  }

  return {
    eyebrow: seg.eyebrow,
    title: seg.subtitle,
    accentColor: INSTRUMENTS[seg.instrumentId]?.accentColor ?? '#38e8ff',
    opacity,
    offsetY,
  };
}

/** Deterministically evaluate the exact UI + audio + cinema camera state at time `t` (seconds). */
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
      camera: null,
      banner: null,
    };
  }

  const localBeat = Math.max(0, beat - seg.startBeat);
  const segmentProgress = clamp01(localBeat / Math.max(1e-6, seg.durationBeats));

  // Resolve source notes & automations (either segment or continuous Finale track!)
  const finaleTrack = seg.useFinaleTrack
    ? timeline.finaleTracks.find((tr) => tr.instrumentId === seg.instrumentId)
    : undefined;
  const evalNotes = finaleTrack ? finaleTrack.notes : seg.notes;
  const evalAutos = finaleTrack ? finaleTrack.automations : seg.automations;
  const evalBeat = finaleTrack ? Math.max(0, beat - finaleTrack.startBeat) : localBeat;
  const presetId = finaleTrack ? finaleTrack.presetId : seg.presetId;

  const spec = INSTRUMENTS[seg.instrumentId];
  const preset = spec.presets.find((p) => p.id === presetId) ?? spec.presets[0];
  const params: Record<string, number> = {
    ...getDefaultParams(seg.instrumentId),
    ...(preset ? preset.params : {}),
  };
  for (const auto of evalAutos) {
    params[auto.paramId] = interpolateCurve(auto.points, evalBeat);
  }

  const activeNotes: number[] = [];
  const activePadsSet = new Set<number>();
  const padHoldBeats = 0.24;

  for (const n of evalNotes) {
    if (evalBeat >= n.startBeat && evalBeat < n.startBeat + n.durationBeats) {
      if (!activeNotes.includes(n.note)) activeNotes.push(n.note);
    }
    if (seg.instrumentId === 'foundry') {
      if (evalBeat >= n.startBeat && evalBeat < n.startBeat + padHoldBeats) {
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
  const camera = evaluateCamera(seg, localBeat, t, timeline.durationSec, galleryHighlight);
  const banner = evaluateBanner(seg, localBeat);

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
    presetId,
    view: seg.view,
    params,
    activeNotes,
    activePads: Array.from(activePadsSet).sort((a, b) => a - b),
    pitchBend,
    modWheel,
    segmentProgress,
    galleryHighlight,
    camera,
    banner,
  };
}
