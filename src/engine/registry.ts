// NBT VST PACK — Complete Registry of all 8 Instruments, Schemas & Presets

import type { DrumPadSpec, InstrumentId, InstrumentSpec, ParamSchema } from './types.ts';

export const FOUNDRY_DRUM_PADS: DrumPadSpec[] = [
  { index: 0, id: 'kick', label: 'Kick', shortLabel: 'BD', midiNote: 36 },
  { index: 1, id: 'rim', label: 'Rimshot', shortLabel: 'RM', midiNote: 37 },
  { index: 2, id: 'snare', label: 'Snare', shortLabel: 'SD', midiNote: 38 },
  { index: 3, id: 'clap', label: 'Clap', shortLabel: 'CP', midiNote: 39 },
  { index: 4, id: 'closedHat', label: 'Closed Hat', shortLabel: 'CH', midiNote: 42 },
  { index: 5, id: 'perc', label: 'Metal Perc', shortLabel: 'PC', midiNote: 43 },
  { index: 6, id: 'tom', label: 'Low Tom', shortLabel: 'TM', midiNote: 45 },
  { index: 7, id: 'openHat', label: 'Open Hat', shortLabel: 'OH', midiNote: 46 },
];

export const INSTRUMENTS: Record<InstrumentId, InstrumentSpec> = {
  orbital: {
    id: 'orbital',
    name: 'ORBITAL',
    subtitle: 'Morphing Wavetable Synthesizer',
    category: 'Wavetable Synth',
    material: 'Anodized Titanium & Cyan Phosphor',
    accentColor: '#38e8ff',
    polyphony: 8,
    modWheelTarget: 'morph',
    defaultOctave: 3,
    params: [
      { id: 'morph', label: 'Morph', min: 0, max: 1, default: 0.28, curve: 'linear', unit: '%', group: 'OSC' },
      { id: 'unison', label: 'Unison', min: 0, max: 1, default: 0.45, curve: 'linear', unit: '%', group: 'OSC' },
      { id: 'lfoRate', label: 'LFO Rate', min: 0.1, max: 12, default: 1.4, curve: 'log', unit: 'Hz', group: 'OSC' },
      { id: 'lfoDepth', label: 'LFO Depth', min: 0, max: 1, default: 0.22, curve: 'linear', unit: '%', group: 'OSC' },
      { id: 'cutoff', label: 'Cutoff', min: 80, max: 18000, default: 4200, curve: 'log', unit: 'Hz', group: 'FILTER' },
      { id: 'resonance', label: 'Reso', min: 0, max: 0.92, default: 0.28, curve: 'linear', unit: '%', group: 'FILTER' },
      { id: 'filterEnv', label: 'Filt Env', min: -1, max: 1, default: 0.48, curve: 'linear', unit: '%', group: 'FILTER' },
      { id: 'attack', label: 'Attack', min: 0.002, max: 2.5, default: 0.008, curve: 'log', unit: 's', group: 'ENV' },
      { id: 'decay', label: 'Decay', min: 0.03, max: 3.5, default: 0.42, curve: 'log', unit: 's', group: 'ENV' },
      { id: 'sustain', label: 'Sustain', min: 0, max: 1, default: 0.55, curve: 'linear', unit: '%', group: 'ENV' },
      { id: 'release', label: 'Release', min: 0.03, max: 4.0, default: 0.55, curve: 'log', unit: 's', group: 'ENV' },
      { id: 'space', label: 'Space', min: 0, max: 1, default: 0.34, curve: 'linear', unit: '%', group: 'SPACE' },
    ],
    presets: [
      {
        id: 'cosmic-pluck',
        name: 'Cosmic Pluck',
        params: {
          morph: 0.28, unison: 0.45, lfoRate: 1.4, lfoDepth: 0.22,
          cutoff: 4200, resonance: 0.28, filterEnv: 0.52,
          attack: 0.005, decay: 0.38, sustain: 0.42, release: 0.55, space: 0.36,
        },
      },
      {
        id: 'nebula-pad',
        name: 'Nebula Pad',
        params: {
          morph: 0.58, unison: 0.78, lfoRate: 0.38, lfoDepth: 0.44,
          cutoff: 2600, resonance: 0.22, filterEnv: 0.28,
          attack: 0.45, decay: 1.6, sustain: 0.85, release: 1.9, space: 0.68,
        },
      },
      {
        id: 'titanium-lead',
        name: 'Titanium Lead',
        params: {
          morph: 0.74, unison: 0.62, lfoRate: 4.8, lfoDepth: 0.14,
          cutoff: 7800, resonance: 0.46, filterEnv: 0.38,
          attack: 0.006, decay: 0.28, sustain: 0.78, release: 0.32, space: 0.28,
        },
      },
      {
        id: 'sub-orbit',
        name: 'Sub Orbit',
        params: {
          morph: 0.12, unison: 0.24, lfoRate: 0.65, lfoDepth: 0.16,
          cutoff: 1150, resonance: 0.34, filterEnv: 0.55,
          attack: 0.004, decay: 0.32, sustain: 0.62, release: 0.36, space: 0.18,
        },
      },
    ],
  },

  kiln: {
    id: 'kiln',
    name: 'KILN',
    subtitle: '4-Operator FM Synthesizer',
    category: '4-Op FM Synth',
    material: 'Glazed Ceramic Enamel & Brushed Brass',
    accentColor: '#f59e42',
    polyphony: 8,
    modWheelTarget: 'modIndex',
    defaultOctave: 4,
    params: [
      {
        id: 'algorithm', label: 'Algo', min: 0, max: 5, default: 0, curve: 'step', step: 1, unit: '', group: 'FM',
        options: ['Dual Tine', 'Bell Fan', 'FM Chain', 'Organ Stack', 'Wood Mallet', 'Glass Cross'],
      },
      { id: 'ratio', label: 'Ratio', min: 0.5, max: 8.0, default: 2.0, curve: 'log', unit: 'x', group: 'FM' },
      { id: 'modIndex', label: 'Index', min: 0, max: 1, default: 0.48, curve: 'linear', unit: '%', group: 'FM' },
      { id: 'feedback', label: 'Feedback', min: 0, max: 1, default: 0.22, curve: 'linear', unit: '%', group: 'FM' },
      { id: 'modDecay', label: 'Mod Decay', min: 0.03, max: 4.0, default: 0.65, curve: 'log', unit: 's', group: 'FM' },
      { id: 'brightness', label: 'Bright', min: 0, max: 1, default: 0.62, curve: 'linear', unit: '%', group: 'TONE' },
      { id: 'attack', label: 'Attack', min: 0.001, max: 1.5, default: 0.004, curve: 'log', unit: 's', group: 'ENV' },
      { id: 'release', label: 'Release', min: 0.04, max: 4.5, default: 0.72, curve: 'log', unit: 's', group: 'ENV' },
      { id: 'chorus', label: 'Chorus', min: 0, max: 1, default: 0.36, curve: 'linear', unit: '%', group: 'SPACE' },
      { id: 'space', label: 'Space', min: 0, max: 1, default: 0.32, curve: 'linear', unit: '%', group: 'SPACE' },
    ],
    presets: [
      {
        id: 'kiln-rhodes',
        name: 'Kiln Rhodes',
        params: {
          algorithm: 0, ratio: 2.0, modIndex: 0.48, feedback: 0.18, modDecay: 0.62,
          brightness: 0.64, attack: 0.003, release: 0.78, chorus: 0.42, space: 0.34,
        },
      },
      {
        id: 'temple-bell',
        name: 'Temple Bell',
        params: {
          algorithm: 1, ratio: 3.5, modIndex: 0.68, feedback: 0.24, modDecay: 1.85,
          brightness: 0.78, attack: 0.002, release: 2.6, chorus: 0.28, space: 0.62,
        },
      },
      {
        id: 'ceramic-marimba',
        name: 'Ceramic Marimba',
        params: {
          algorithm: 4, ratio: 4.0, modIndex: 0.56, feedback: 0.12, modDecay: 0.14,
          brightness: 0.58, attack: 0.001, release: 0.38, chorus: 0.15, space: 0.26,
        },
      },
      {
        id: 'molten-brass',
        name: 'Molten Brass',
        params: {
          algorithm: 2, ratio: 1.0, modIndex: 0.62, feedback: 0.68, modDecay: 1.2,
          brightness: 0.72, attack: 0.065, release: 0.52, chorus: 0.48, space: 0.38,
        },
      },
    ],
  },

  luthier: {
    id: 'luthier',
    name: 'LUTHIER',
    subtitle: 'Physical-Model Plucked String',
    category: 'Physical String',
    material: 'Bookmatched Walnut & Aged Brass',
    accentColor: '#d99b52',
    polyphony: 8,
    modWheelTarget: 'brightness',
    defaultOctave: 3,
    params: [
      { id: 'pickPos', label: 'Pick Pos', min: 0.06, max: 0.5, default: 0.19, curve: 'linear', unit: '%', group: 'STRING' },
      { id: 'brightness', label: 'Bright', min: 0, max: 1, default: 0.66, curve: 'linear', unit: '%', group: 'STRING' },
      { id: 'decay', label: 'Decay', min: 0.25, max: 8.0, default: 2.4, curve: 'log', unit: 's', group: 'STRING' },
      { id: 'damping', label: 'Damping', min: 0, max: 1, default: 0.28, curve: 'linear', unit: '%', group: 'STRING' },
      { id: 'pluckHardness', label: 'Pluck', min: 0, max: 1, default: 0.58, curve: 'linear', unit: '%', group: 'STRING' },
      { id: 'stiffness', label: 'Tension', min: 0, max: 1, default: 0.22, curve: 'linear', unit: '%', group: 'STRING' },
      { id: 'body', label: 'Body', min: 0, max: 1, default: 0.65, curve: 'linear', unit: '%', group: 'BODY' },
      { id: 'bodySize', label: 'Size', min: 0.6, max: 1.6, default: 1.0, curve: 'linear', unit: 'x', group: 'BODY' },
      { id: 'stereoWidth', label: 'Width', min: 0, max: 1, default: 0.52, curve: 'linear', unit: '%', group: 'SPACE' },
      { id: 'space', label: 'Space', min: 0, max: 1, default: 0.34, curve: 'linear', unit: '%', group: 'SPACE' },
    ],
    presets: [
      {
        id: 'walnut-acoustic',
        name: 'Walnut Acoustic',
        params: {
          pickPos: 0.19, brightness: 0.68, decay: 2.5, damping: 0.26, pluckHardness: 0.6,
          stiffness: 0.22, body: 0.66, bodySize: 1.0, stereoWidth: 0.52, space: 0.34,
        },
      },
      {
        id: 'concert-harp',
        name: 'Concert Harp',
        params: {
          pickPos: 0.38, brightness: 0.54, decay: 5.2, damping: 0.18, pluckHardness: 0.38,
          stiffness: 0.14, body: 0.72, bodySize: 1.32, stereoWidth: 0.78, space: 0.58,
        },
      },
      {
        id: 'nylon-classical',
        name: 'Nylon Classical',
        params: {
          pickPos: 0.32, brightness: 0.44, decay: 2.1, damping: 0.42, pluckHardness: 0.34,
          stiffness: 0.1, body: 0.78, bodySize: 0.96, stereoWidth: 0.42, space: 0.38,
        },
      },
      {
        id: 'brass-harpsichord',
        name: 'Brass Harpsichord',
        params: {
          pickPos: 0.08, brightness: 0.92, decay: 2.8, damping: 0.14, pluckHardness: 0.92,
          stiffness: 0.58, body: 0.48, bodySize: 0.78, stereoWidth: 0.62, space: 0.28,
        },
      },
    ],
  },

  mica: {
    id: 'mica',
    name: 'MICA',
    subtitle: 'Synthesized Granular Cloud Engine',
    category: 'Granular Synth',
    material: 'Frosted Dichroic Glass & Silver',
    accentColor: '#b794ff',
    polyphony: 6,
    modWheelTarget: 'spray',
    defaultOctave: 4,
    params: [
      {
        id: 'source', label: 'Source', min: 0, max: 3, default: 0, curve: 'step', step: 1, unit: '', group: 'BUFFER',
        options: ['Glass Harmonics', 'Bowed Drone', 'Pluck Cloud', 'Metal Choir'],
      },
      { id: 'position', label: 'Position', min: 0, max: 1, default: 0.32, curve: 'linear', unit: '%', group: 'BUFFER' },
      { id: 'freeze', label: 'Freeze', min: 0, max: 1, default: 0, curve: 'step', step: 1, unit: '', group: 'BUFFER' },
      { id: 'density', label: 'Density', min: 4, max: 42, default: 18, curve: 'log', unit: '/s', group: 'GRAIN' },
      { id: 'size', label: 'Size', min: 0.025, max: 0.35, default: 0.13, curve: 'log', unit: 's', group: 'GRAIN' },
      { id: 'spray', label: 'Spray', min: 0, max: 1, default: 0.36, curve: 'linear', unit: '%', group: 'GRAIN' },
      { id: 'pitch', label: 'Pitch', min: -12, max: 12, default: 0, curve: 'linear', unit: 'st', group: 'GRAIN' },
      { id: 'reverse', label: 'Reverse', min: 0, max: 1, default: 0.22, curve: 'linear', unit: '%', group: 'GRAIN' },
      { id: 'filter', label: 'Tone', min: 300, max: 16000, default: 7800, curve: 'log', unit: 'Hz', group: 'TONE' },
      { id: 'space', label: 'Space', min: 0, max: 1, default: 0.52, curve: 'linear', unit: '%', group: 'SPACE' },
    ],
    presets: [
      {
        id: 'crystalline-cloud',
        name: 'Crystalline Cloud',
        params: {
          source: 0, position: 0.32, freeze: 0, density: 20, size: 0.14,
          spray: 0.36, pitch: 0, reverse: 0.24, filter: 8200, space: 0.54,
        },
      },
      {
        id: 'frozen-shimmer',
        name: 'Frozen Shimmer',
        params: {
          source: 3, position: 0.54, freeze: 1, density: 28, size: 0.19,
          spray: 0.58, pitch: 12, reverse: 0.55, filter: 11500, space: 0.72,
        },
      },
      {
        id: 'amber-swirl',
        name: 'Amber Swirl',
        params: {
          source: 1, position: 0.25, freeze: 0, density: 14, size: 0.24,
          spray: 0.28, pitch: 0, reverse: 0.12, filter: 4200, space: 0.58,
        },
      },
      {
        id: 'reverse-droplets',
        name: 'Reverse Droplets',
        params: {
          source: 2, position: 0.42, freeze: 0, density: 30, size: 0.06,
          spray: 0.74, pitch: 0, reverse: 0.78, filter: 9800, space: 0.48,
        },
      },
    ],
  },

  foundry: {
    id: 'foundry',
    name: 'FOUNDRY',
    subtitle: 'Analog-Synthesized Drum Machine',
    category: 'Drum Machine',
    material: 'Cast Iron, Raw Concrete & Amber LEDs',
    accentColor: '#ff6b2b',
    polyphony: 8,
    isDrumMachine: true,
    hasSequencer: true,
    modWheelTarget: 'drive',
    defaultOctave: 2,
    drumPads: FOUNDRY_DRUM_PADS,
    params: [
      { id: 'playing', label: 'Run', min: 0, max: 1, default: 0, curve: 'step', step: 1, unit: '', group: 'SEQ' },
      { id: 'bpm', label: 'Tempo', min: 70, max: 180, default: 124, curve: 'linear', unit: 'BPM', group: 'SEQ' },
      { id: 'swing', label: 'Swing', min: 0, max: 0.6, default: 0.14, curve: 'linear', unit: '%', group: 'SEQ' },
      {
        id: 'pattern', label: 'Pattern', min: 0, max: 3, default: 0, curve: 'step', step: 1, unit: '', group: 'SEQ',
        options: ['Forge Electro', 'Iron Break', 'Sub Industrial', 'Minimal Pulse'],
      },
      { id: 'kickTune', label: 'Kick Tune', min: -12, max: 12, default: 0, curve: 'linear', unit: 'st', group: 'VOICE' },
      { id: 'kickDecay', label: 'Kick Decay', min: 0.08, max: 0.9, default: 0.36, curve: 'log', unit: 's', group: 'VOICE' },
      { id: 'snareTune', label: 'Snare Tune', min: -12, max: 12, default: 0, curve: 'linear', unit: 'st', group: 'VOICE' },
      { id: 'snareSnap', label: 'Snare Snap', min: 0, max: 1, default: 0.68, curve: 'linear', unit: '%', group: 'VOICE' },
      { id: 'hatDecay', label: 'Hat Decay', min: 0.03, max: 0.55, default: 0.12, curve: 'log', unit: 's', group: 'VOICE' },
      { id: 'drive', label: 'Forge', min: 0, max: 1, default: 0.32, curve: 'linear', unit: '%', group: 'MASTER' },
    ],
    presets: [
      {
        id: 'forge-electro',
        name: 'Forge Electro',
        params: {
          playing: 0, bpm: 124, swing: 0.14, pattern: 0,
          kickTune: 0, kickDecay: 0.36, snareTune: 0, snareSnap: 0.7, hatDecay: 0.11, drive: 0.34,
        },
      },
      {
        id: 'iron-break',
        name: 'Iron Break',
        params: {
          playing: 0, bpm: 128, swing: 0.28, pattern: 1,
          kickTune: 2, kickDecay: 0.28, snareTune: 3, snareSnap: 0.84, hatDecay: 0.08, drive: 0.42,
        },
      },
      {
        id: 'sub-industrial',
        name: 'Sub Industrial',
        params: {
          playing: 0, bpm: 120, swing: 0.05, pattern: 2,
          kickTune: -5, kickDecay: 0.68, snareTune: -3, snareSnap: 0.62, hatDecay: 0.18, drive: 0.64,
        },
      },
      {
        id: 'minimal-pulse',
        name: 'Minimal Pulse',
        params: {
          playing: 0, bpm: 126, swing: 0.2, pattern: 3,
          kickTune: -2, kickDecay: 0.24, snareTune: 5, snareSnap: 0.52, hatDecay: 0.06, drive: 0.22,
        },
      },
    ],
  },

  rosin: {
    id: 'rosin',
    name: 'ROSIN',
    subtitle: 'Bowed & Modal Resonator Synth',
    category: 'Bowed / Modal Synth',
    material: 'Dark Amber Rosin Lacquer & Ebony',
    accentColor: '#e8a838',
    polyphony: 6,
    modWheelTarget: 'bowPressure',
    defaultOctave: 3,
    params: [
      {
        id: 'body', label: 'Body', min: 0, max: 3, default: 0, curve: 'step', step: 1, unit: '', group: 'MODAL',
        options: ['Cello', 'Glass', 'Metal Bar', 'Bronze Bell'],
      },
      { id: 'bowPressure', label: 'Pressure', min: 0, max: 1, default: 0.58, curve: 'linear', unit: '%', group: 'BOW' },
      { id: 'bowSpeed', label: 'Bow Speed', min: 0, max: 1, default: 0.62, curve: 'linear', unit: '%', group: 'BOW' },
      { id: 'strike', label: 'Strike', min: 0, max: 1, default: 0.18, curve: 'linear', unit: '%', group: 'BOW' },
      { id: 'brightness', label: 'Bright', min: 0, max: 1, default: 0.58, curve: 'linear', unit: '%', group: 'MODAL' },
      { id: 'decay', label: 'Decay', min: 0.2, max: 6.0, default: 1.8, curve: 'log', unit: 's', group: 'MODAL' },
      { id: 'inharmonicity', label: 'Shimmer', min: 0, max: 1, default: 0.14, curve: 'linear', unit: '%', group: 'MODAL' },
      { id: 'vibrato', label: 'Vibrato', min: 0, max: 1, default: 0.28, curve: 'linear', unit: '%', group: 'BOW' },
      { id: 'attack', label: 'Attack', min: 0.01, max: 2.0, default: 0.16, curve: 'log', unit: 's', group: 'ENV' },
      { id: 'space', label: 'Space', min: 0, max: 1, default: 0.42, curve: 'linear', unit: '%', group: 'SPACE' },
    ],
    presets: [
      {
        id: 'amber-cello',
        name: 'Amber Cello',
        params: {
          body: 0, bowPressure: 0.62, bowSpeed: 0.64, strike: 0.12, brightness: 0.56,
          decay: 1.6, inharmonicity: 0.08, vibrato: 0.34, attack: 0.18, space: 0.42,
        },
      },
      {
        id: 'singing-glass',
        name: 'Singing Glass',
        params: {
          body: 1, bowPressure: 0.48, bowSpeed: 0.72, strike: 0.16, brightness: 0.74,
          decay: 3.4, inharmonicity: 0.22, vibrato: 0.22, attack: 0.24, space: 0.62,
        },
      },
      {
        id: 'vibe-bar',
        name: 'Vibe Bar',
        params: {
          body: 2, bowPressure: 0.08, bowSpeed: 0.15, strike: 0.92, brightness: 0.68,
          decay: 2.6, inharmonicity: 0.18, vibrato: 0.45, attack: 0.01, space: 0.46,
        },
      },
      {
        id: 'cathedral-bell',
        name: 'Cathedral Bell',
        params: {
          body: 3, bowPressure: 0.32, bowSpeed: 0.45, strike: 0.85, brightness: 0.78,
          decay: 4.5, inharmonicity: 0.36, vibrato: 0.12, attack: 0.015, space: 0.66,
        },
      },
    ],
  },

  chorale: {
    id: 'chorale',
    name: 'CHORALE',
    subtitle: 'Vocal Formant Choir Synthesizer',
    category: 'Vocal Formant Synth',
    material: 'Vintage Cream Bakelite & Gilded Brass',
    accentColor: '#e85d75',
    polyphony: 8,
    modWheelTarget: 'vowel',
    defaultOctave: 3,
    params: [
      { id: 'vowel', label: 'Vowel', min: 0, max: 4, default: 0.15, curve: 'linear', unit: '', group: 'FORMANT' },
      { id: 'formantShift', label: 'Gender', min: -12, max: 12, default: 0, curve: 'linear', unit: 'st', group: 'FORMANT' },
      { id: 'breath', label: 'Breath', min: 0, max: 1, default: 0.22, curve: 'linear', unit: '%', group: 'VOICE' },
      { id: 'brightness', label: 'Air', min: 0, max: 1, default: 0.58, curve: 'linear', unit: '%', group: 'VOICE' },
      { id: 'vibratoRate', label: 'Vib Rate', min: 2, max: 8, default: 5.2, curve: 'linear', unit: 'Hz', group: 'VOICE' },
      { id: 'vibratoDepth', label: 'Vib Depth', min: 0, max: 1, default: 0.34, curve: 'linear', unit: '%', group: 'VOICE' },
      { id: 'spread', label: 'Choir', min: 0, max: 1, default: 0.64, curve: 'linear', unit: '%', group: 'SPACE' },
      { id: 'attack', label: 'Attack', min: 0.02, max: 2.5, default: 0.26, curve: 'log', unit: 's', group: 'ENV' },
      { id: 'release', label: 'Release', min: 0.08, max: 4.0, default: 0.85, curve: 'log', unit: 's', group: 'ENV' },
      { id: 'space', label: 'Space', min: 0, max: 1, default: 0.48, curve: 'linear', unit: '%', group: 'SPACE' },
    ],
    presets: [
      {
        id: 'cathedral-aah',
        name: 'Cathedral Aah',
        params: {
          vowel: 0.15, formantShift: 0, breath: 0.22, brightness: 0.6,
          vibratoRate: 5.2, vibratoDepth: 0.34, spread: 0.66, attack: 0.24, release: 0.95, space: 0.54,
        },
      },
      {
        id: 'soprano-ooh',
        name: 'Soprano Ooh',
        params: {
          vowel: 3.7, formantShift: 4.5, breath: 0.32, brightness: 0.72,
          vibratoRate: 5.8, vibratoDepth: 0.44, spread: 0.74, attack: 0.34, release: 1.35, space: 0.64,
        },
      },
      {
        id: 'baritone-chant',
        name: 'Baritone Chant',
        params: {
          vowel: 2.9, formantShift: -5.5, breath: 0.16, brightness: 0.44,
          vibratoRate: 4.4, vibratoDepth: 0.24, spread: 0.58, attack: 0.28, release: 1.1, space: 0.56,
        },
      },
      {
        id: 'formant-morph',
        name: 'Formant Morph',
        params: {
          vowel: 1.4, formantShift: 1.5, breath: 0.26, brightness: 0.78,
          vibratoRate: 5.6, vibratoDepth: 0.38, spread: 0.82, attack: 0.12, release: 0.72, space: 0.48,
        },
      },
    ],
  },

  basalt: {
    id: 'basalt',
    name: 'BASALT',
    subtitle: 'Monophonic Acid & Ladder Bass',
    category: 'Mono Acid Bass',
    material: 'Matte Black Basalt & Acid Phosphor CRT',
    accentColor: '#76ff3a',
    polyphony: 1,
    hasSequencer: true,
    modWheelTarget: 'cutoff',
    defaultOctave: 2,
    params: [
      { id: 'waveform', label: 'Wave', min: 0, max: 1, default: 0.12, curve: 'linear', unit: '%', group: 'OSC' },
      { id: 'sub', label: 'Sub', min: 0, max: 1, default: 0.42, curve: 'linear', unit: '%', group: 'OSC' },
      { id: 'glide', label: 'Glide', min: 0, max: 0.35, default: 0.055, curve: 'linear', unit: 's', group: 'OSC' },
      { id: 'cutoff', label: 'Cutoff', min: 60, max: 12000, default: 680, curve: 'log', unit: 'Hz', group: 'FILTER' },
      { id: 'resonance', label: 'Reso', min: 0, max: 0.96, default: 0.68, curve: 'linear', unit: '%', group: 'FILTER' },
      { id: 'envMod', label: 'Env Mod', min: 0, max: 1, default: 0.72, curve: 'linear', unit: '%', group: 'FILTER' },
      { id: 'envDecay', label: 'Decay', min: 0.04, max: 1.5, default: 0.28, curve: 'log', unit: 's', group: 'FILTER' },
      { id: 'accent', label: 'Accent', min: 0, max: 1, default: 0.66, curve: 'linear', unit: '%', group: 'FILTER' },
      { id: 'drive', label: 'Drive', min: 0, max: 1, default: 0.44, curve: 'linear', unit: '%', group: 'MASTER' },
      { id: 'playing', label: 'Seq Run', min: 0, max: 1, default: 0, curve: 'step', step: 1, unit: '', group: 'SEQ' },
      { id: 'bpm', label: 'Tempo', min: 70, max: 180, default: 124, curve: 'linear', unit: 'BPM', group: 'SEQ' },
      {
        id: 'pattern', label: 'Pattern', min: 0, max: 3, default: 0, curve: 'step', step: 1, unit: '', group: 'SEQ',
        options: ['Acid 303', 'Magma Pulse', 'Obsidian Arp', 'Sub Roller'],
      },
    ],
    presets: [
      {
        id: 'acid-squelch',
        name: 'Acid Squelch',
        params: {
          waveform: 0.08, sub: 0.38, glide: 0.055, cutoff: 640, resonance: 0.72,
          envMod: 0.78, envDecay: 0.26, accent: 0.72, drive: 0.46, playing: 0, bpm: 124, pattern: 0,
        },
      },
      {
        id: 'basalt-sub',
        name: 'Basalt Sub',
        params: {
          waveform: 0.92, sub: 0.82, glide: 0.04, cutoff: 340, resonance: 0.28,
          envMod: 0.45, envDecay: 0.34, accent: 0.45, drive: 0.28, playing: 0, bpm: 124, pattern: 3,
        },
      },
      {
        id: 'volcanic-drive',
        name: 'Volcanic Drive',
        params: {
          waveform: 0.25, sub: 0.5, glide: 0.07, cutoff: 980, resonance: 0.84,
          envMod: 0.88, envDecay: 0.22, accent: 0.88, drive: 0.82, playing: 0, bpm: 128, pattern: 1,
        },
      },
      {
        id: 'liquid-glide',
        name: 'Liquid Glide',
        params: {
          waveform: 0.55, sub: 0.46, glide: 0.14, cutoff: 1200, resonance: 0.58,
          envMod: 0.62, envDecay: 0.42, accent: 0.55, drive: 0.32, playing: 0, bpm: 120, pattern: 2,
        },
      },
    ],
  },
};

export const INSTRUMENT_IDS: InstrumentId[] = [
  'orbital',
  'kiln',
  'luthier',
  'mica',
  'foundry',
  'rosin',
  'chorale',
  'basalt',
];

export const INSTRUMENT_LIST: InstrumentSpec[] = INSTRUMENT_IDS.map((id) => INSTRUMENTS[id]);

export function getInstrumentSpec(id: InstrumentId): InstrumentSpec {
  return INSTRUMENTS[id];
}

export function getParamSchema(id: InstrumentId, paramId: string): ParamSchema | undefined {
  return INSTRUMENTS[id].params.find((p) => p.id === paramId);
}

export function getDefaultParams(id: InstrumentId): Record<string, number> {
  const spec = INSTRUMENTS[id];
  const out: Record<string, number> = {};
  for (const p of spec.params) {
    out[p.id] = p.default;
  }
  return out;
}
