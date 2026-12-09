// NBT VST PACK — Per-Instrument Spatial Coordinate & Control Mapping
// Pixel-calibrated against the actual generated 1920x1080 NB3 faceplates.
// All coordinates are percentage values inside the 16:9 (1920x1080) hardware faceplate stage.

import type { InstrumentId } from '@engine/types';

export type ControlWidgetKind = 'knob' | 'slider' | 'switch' | 'step-knob';

export interface RectPct {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ControlPlacement {
  paramId: string;
  kind: ControlWidgetKind;
  /** Center X in % of faceplate width (0..100) */
  x: number;
  /** Center Y in % of faceplate height (0..100) */
  y: number;
  /** Visual size scale (1.0 = standard 98px knob at 1920x1080) */
  scale?: number;
}

export interface InstrumentLayout {
  id: InstrumentId;
  dialStyle: 'light' | 'dark';
  keyStyle: 'classic' | 'dark' | 'none';
  labelTone: 'light' | 'dark';
  displayRect: RectPct;
  bottomRect: RectPct;
  controls: ControlPlacement[];
}

export const INSTRUMENT_LAYOUTS: Record<InstrumentId, InstrumentLayout> = {
  orbital: {
    id: 'orbital',
    dialStyle: 'light',
    keyStyle: 'dark',
    labelTone: 'light',
    displayRect: { x: 37.4, y: 9.2, w: 56.9, h: 14.8 },
    bottomRect: { x: 5.0, y: 74.8, w: 90.0, h: 17.6 },
    controls: [
      // Section 1: OSC
      { paramId: 'morph', kind: 'knob', x: 9.4, y: 45.0, scale: 0.96 },
      { paramId: 'unison', kind: 'knob', x: 19.6, y: 45.0, scale: 0.96 },
      { paramId: 'lfoRate', kind: 'knob', x: 9.4, y: 61.8, scale: 0.9 },
      { paramId: 'lfoDepth', kind: 'knob', x: 19.6, y: 61.8, scale: 0.9 },
      // Section 2: FILTER
      { paramId: 'cutoff', kind: 'knob', x: 38.2, y: 45.5, scale: 1.08 },
      { paramId: 'resonance', kind: 'knob', x: 33.0, y: 62.2, scale: 0.88 },
      { paramId: 'filterEnv', kind: 'knob', x: 43.4, y: 62.2, scale: 0.88 },
      // Section 3: ENV (4 vertical NB3 faders)
      { paramId: 'attack', kind: 'slider', x: 54.0, y: 52.8, scale: 0.88 },
      { paramId: 'decay', kind: 'slider', x: 59.2, y: 52.8, scale: 0.88 },
      { paramId: 'sustain', kind: 'slider', x: 64.4, y: 52.8, scale: 0.88 },
      { paramId: 'release', kind: 'slider', x: 69.6, y: 52.8, scale: 0.88 },
      // Section 4: SPACE
      { paramId: 'space', kind: 'knob', x: 85.2, y: 53.0, scale: 1.24 },
    ],
  },

  kiln: {
    id: 'kiln',
    dialStyle: 'dark',
    keyStyle: 'classic',
    labelTone: 'dark',
    displayRect: { x: 36.1, y: 9.0, w: 57.5, h: 16.5 },
    bottomRect: { x: 6.2, y: 75.6, w: 87.6, h: 15.6 },
    controls: [
      // Section 1: FM
      { paramId: 'algorithm', kind: 'step-knob', x: 10.6, y: 46.8, scale: 0.84 },
      { paramId: 'ratio', kind: 'knob', x: 21.0, y: 46.8, scale: 0.86 },
      { paramId: 'modIndex', kind: 'knob', x: 9.0, y: 62.8, scale: 0.8 },
      { paramId: 'feedback', kind: 'knob', x: 16.0, y: 62.8, scale: 0.8 },
      { paramId: 'modDecay', kind: 'knob', x: 23.0, y: 62.8, scale: 0.8 },
      // Section 2: TONE
      { paramId: 'brightness', kind: 'knob', x: 38.6, y: 54.0, scale: 1.22 },
      // Section 3: ENV (2 vertical faders)
      { paramId: 'attack', kind: 'slider', x: 57.6, y: 54.0, scale: 0.84 },
      { paramId: 'release', kind: 'slider', x: 65.8, y: 54.0, scale: 0.84 },
      // Section 4: SPACE
      { paramId: 'chorus', kind: 'knob', x: 79.4, y: 54.0, scale: 0.98 },
      { paramId: 'space', kind: 'knob', x: 89.2, y: 54.0, scale: 0.98 },
    ],
  },

  luthier: {
    id: 'luthier',
    dialStyle: 'light',
    keyStyle: 'classic',
    labelTone: 'light',
    displayRect: { x: 37.4, y: 11.4, w: 55.2, h: 12.2 },
    bottomRect: { x: 6.8, y: 72.8, w: 86.4, h: 16.8 },
    controls: [
      // Section 1: STRING (3x2 grid inside x 6..34, y 38..67)
      { paramId: 'pickPos', kind: 'knob', x: 11.2, y: 46.0, scale: 0.86 },
      { paramId: 'brightness', kind: 'knob', x: 20.0, y: 46.0, scale: 0.86 },
      { paramId: 'pluckHardness', kind: 'knob', x: 28.8, y: 46.0, scale: 0.86 },
      { paramId: 'decay', kind: 'knob', x: 11.2, y: 60.8, scale: 0.86 },
      { paramId: 'damping', kind: 'knob', x: 20.0, y: 60.8, scale: 0.86 },
      { paramId: 'stiffness', kind: 'knob', x: 28.8, y: 60.8, scale: 0.86 },
      // Section 2: BODY
      { paramId: 'body', kind: 'knob', x: 43.4, y: 53.5, scale: 1.14 },
      { paramId: 'bodySize', kind: 'knob', x: 56.6, y: 53.5, scale: 1.14 },
      // Section 3: SPACE
      { paramId: 'stereoWidth', kind: 'knob', x: 73.6, y: 53.5, scale: 1.1 },
      { paramId: 'space', kind: 'knob', x: 86.4, y: 53.5, scale: 1.1 },
    ],
  },

  mica: {
    id: 'mica',
    dialStyle: 'dark',
    keyStyle: 'dark',
    labelTone: 'dark',
    displayRect: { x: 36.8, y: 11.5, w: 56.4, h: 17.5 },
    bottomRect: { x: 6.8, y: 76.6, w: 86.4, h: 12.6 },
    controls: [
      // Section 1: BUFFER
      { paramId: 'source', kind: 'step-knob', x: 10.6, y: 48.8, scale: 0.84 },
      { paramId: 'position', kind: 'knob', x: 21.0, y: 48.8, scale: 0.86 },
      { paramId: 'freeze', kind: 'switch', x: 16.0, y: 64.0, scale: 0.88 },
      // Section 2: GRAIN
      { paramId: 'density', kind: 'knob', x: 33.4, y: 48.8, scale: 0.84 },
      { paramId: 'size', kind: 'knob', x: 43.8, y: 48.8, scale: 0.84 },
      { paramId: 'spray', kind: 'knob', x: 31.6, y: 63.8, scale: 0.78 },
      { paramId: 'pitch', kind: 'knob', x: 38.6, y: 63.8, scale: 0.78 },
      { paramId: 'reverse', kind: 'knob', x: 45.6, y: 63.8, scale: 0.78 },
      // Section 3: TONE
      { paramId: 'filter', kind: 'knob', x: 61.4, y: 55.5, scale: 1.2 },
      // Section 4: SPACE
      { paramId: 'space', kind: 'knob', x: 84.0, y: 55.5, scale: 1.2 },
    ],
  },

  foundry: {
    id: 'foundry',
    dialStyle: 'light',
    keyStyle: 'none',
    labelTone: 'light',
    displayRect: { x: 37.3, y: 10.6, w: 55.8, h: 14.5 },
    bottomRect: { x: 6.2, y: 74.2, w: 87.6, h: 17.2 },
    controls: [
      // Section 1: SEQ
      { paramId: 'playing', kind: 'switch', x: 11.4, y: 46.8, scale: 0.92 },
      { paramId: 'bpm', kind: 'knob', x: 23.8, y: 46.8, scale: 0.94 },
      { paramId: 'swing', kind: 'knob', x: 12.6, y: 61.8, scale: 0.86 },
      { paramId: 'pattern', kind: 'step-knob', x: 25.0, y: 61.8, scale: 0.86 },
      // Section 2: VOICE
      { paramId: 'kickTune', kind: 'knob', x: 41.0, y: 46.5, scale: 0.86 },
      { paramId: 'kickDecay', kind: 'knob', x: 50.0, y: 46.5, scale: 0.86 },
      { paramId: 'hatDecay', kind: 'knob', x: 59.0, y: 46.5, scale: 0.86 },
      { paramId: 'snareTune', kind: 'knob', x: 44.8, y: 61.8, scale: 0.86 },
      { paramId: 'snareSnap', kind: 'knob', x: 55.2, y: 61.8, scale: 0.86 },
      // Section 3: MASTER
      { paramId: 'drive', kind: 'knob', x: 80.8, y: 54.0, scale: 1.28 },
    ],
  },

  rosin: {
    id: 'rosin',
    dialStyle: 'light',
    keyStyle: 'classic',
    labelTone: 'light',
    displayRect: { x: 30.2, y: 8.6, w: 61.1, h: 13.0 },
    bottomRect: { x: 6.6, y: 76.2, w: 86.8, h: 15.8 },
    controls: [
      // Section 1: BOW
      { paramId: 'bowPressure', kind: 'knob', x: 10.6, y: 45.2, scale: 0.94 },
      { paramId: 'bowSpeed', kind: 'knob', x: 21.0, y: 45.2, scale: 0.94 },
      { paramId: 'strike', kind: 'knob', x: 10.6, y: 62.4, scale: 0.9 },
      { paramId: 'vibrato', kind: 'knob', x: 21.0, y: 62.4, scale: 0.9 },
      // Section 2: MODAL
      { paramId: 'body', kind: 'step-knob', x: 33.4, y: 45.2, scale: 0.94 },
      { paramId: 'brightness', kind: 'knob', x: 44.0, y: 45.2, scale: 0.94 },
      { paramId: 'decay', kind: 'knob', x: 33.4, y: 62.4, scale: 0.9 },
      { paramId: 'inharmonicity', kind: 'knob', x: 44.0, y: 62.4, scale: 0.9 },
      // Section 3: ENV
      { paramId: 'attack', kind: 'slider', x: 61.2, y: 53.5, scale: 0.92 },
      // Section 4: SPACE
      { paramId: 'space', kind: 'knob', x: 83.8, y: 53.5, scale: 1.24 },
    ],
  },

  chorale: {
    id: 'chorale',
    dialStyle: 'dark',
    keyStyle: 'classic',
    labelTone: 'dark',
    displayRect: { x: 36.8, y: 8.0, w: 55.4, h: 12.8 },
    bottomRect: { x: 6.0, y: 76.8, w: 88.0, h: 15.0 },
    controls: [
      // Section 1: FORMANT
      { paramId: 'vowel', kind: 'knob', x: 14.8, y: 44.8, scale: 1.12 },
      { paramId: 'formantShift', kind: 'knob', x: 14.8, y: 61.8, scale: 0.88 },
      // Section 2: VOICE
      { paramId: 'breath', kind: 'knob', x: 32.8, y: 44.8, scale: 0.9 },
      { paramId: 'brightness', kind: 'knob', x: 43.4, y: 44.8, scale: 0.9 },
      { paramId: 'vibratoRate', kind: 'knob', x: 32.8, y: 61.6, scale: 0.88 },
      { paramId: 'vibratoDepth', kind: 'knob', x: 43.4, y: 61.6, scale: 0.88 },
      // Section 3: ENV (2 vertical faders)
      { paramId: 'attack', kind: 'slider', x: 57.6, y: 53.0, scale: 0.86 },
      { paramId: 'release', kind: 'slider', x: 65.8, y: 53.0, scale: 0.86 },
      // Section 4: SPACE
      { paramId: 'spread', kind: 'knob', x: 80.2, y: 53.0, scale: 0.98 },
      { paramId: 'space', kind: 'knob', x: 90.2, y: 53.0, scale: 0.98 },
    ],
  },

  basalt: {
    id: 'basalt',
    dialStyle: 'light',
    keyStyle: 'dark',
    labelTone: 'light',
    displayRect: { x: 39.8, y: 10.5, w: 53.6, h: 12.2 },
    bottomRect: { x: 5.0, y: 77.2, w: 90.0, h: 15.2 },
    controls: [
      // Section 1: OSC
      { paramId: 'waveform', kind: 'knob', x: 10.0, y: 46.8, scale: 0.92 },
      { paramId: 'sub', kind: 'knob', x: 20.6, y: 46.8, scale: 0.92 },
      { paramId: 'glide', kind: 'knob', x: 15.3, y: 63.4, scale: 0.92 },
      // Section 2: FILTER
      { paramId: 'cutoff', kind: 'knob', x: 33.0, y: 46.8, scale: 1.02 },
      { paramId: 'resonance', kind: 'knob', x: 43.8, y: 46.8, scale: 1.02 },
      { paramId: 'envMod', kind: 'knob', x: 31.4, y: 64.0, scale: 0.82 },
      { paramId: 'envDecay', kind: 'knob', x: 38.4, y: 64.0, scale: 0.82 },
      { paramId: 'accent', kind: 'knob', x: 45.4, y: 64.0, scale: 0.82 },
      // Section 3: SEQ
      { paramId: 'playing', kind: 'switch', x: 56.8, y: 46.8, scale: 0.94 },
      { paramId: 'bpm', kind: 'knob', x: 67.0, y: 46.8, scale: 0.92 },
      { paramId: 'pattern', kind: 'step-knob', x: 61.8, y: 63.8, scale: 0.9 },
      // Section 4: MASTER
      { paramId: 'drive', kind: 'knob', x: 84.4, y: 54.5, scale: 1.24 },
    ],
  },
};
