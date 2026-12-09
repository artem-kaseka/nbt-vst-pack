// NBT VST PACK — Shared Engine & DSP Type Definitions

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
  unit: string;
  group: string;
  step?: number;
  options?: string[];
}

export interface Preset {
  id: string;
  name: string;
  params: Record<string, number>;
}

export interface DrumPadSpec {
  index: number;
  id: string;
  label: string;
  shortLabel: string;
  midiNote: number;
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
  defaultOctave: number;
  params: ParamSchema[];
  presets: Preset[];
  drumPads?: DrumPadSpec[];
}

export interface MeterData {
  peakL: number;
  peakR: number;
  rmsL: number;
  rmsR: number;
  activeVoices: number;
  currentStep: number;
  waveform: Float32Array;
  spectrum: Float32Array;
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

export interface ScheduledWorkletEvent {
  frame: number;
  type:
    | 'noteOn'
    | 'noteOff'
    | 'allNotesOff'
    | 'param'
    | 'pitchBend'
    | 'modWheel'
    | 'gate'
    | 'drumStep'
    | 'reset';
  note?: number;
  velocity?: number;
  paramId?: string;
  value?: number;
  voiceIndex?: number;
  stepIndex?: number;
}
