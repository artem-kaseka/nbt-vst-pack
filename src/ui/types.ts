// NBT VST PACK — UI Types & Engine Adapter Contract
// Strictly aligned with docs/ENGINE-API.md and src/engine/types.ts.

import type { AudioEngine } from '@engine/audioEngine';
import type {
  EngineEvents,
  InstrumentId,
  MeterData,
} from '@engine/types';

export type UIViewMode = 'gallery' | 'instrument' | 'endcard';

// Compile-time guarantee that AudioEngine satisfies EngineAdapter
export type _AssertAudioEngineAssignable = AudioEngine extends EngineAdapter ? true : never;

/**
 * Structural subset of AudioEngine from @engine/audioEngine (docs/ENGINE-API.md).
 * Any real AudioEngine instance satisfies this interface directly.
 */
export interface EngineAdapter {
  init(): Promise<void>;
  isReady(): boolean;
  getActiveInstrument(): InstrumentId;
  setActiveInstrument(id: InstrumentId): void;
  noteOn(note: number, velocity?: number, instrumentId?: InstrumentId): void;
  noteOff(note: number, instrumentId?: InstrumentId): void;
  allNotesOff(instrumentId?: InstrumentId): void;
  getActiveNotes(instrumentId?: InstrumentId): ReadonlySet<number>;
  setParam(paramId: string, value: number, instrumentId?: InstrumentId): void;
  getParam(paramId: string, instrumentId?: InstrumentId): number;
  getAllParams(instrumentId?: InstrumentId): Record<string, number>;
  loadPreset(presetId: string, instrumentId?: InstrumentId): void;
  getActivePreset(instrumentId?: InstrumentId): string;
  setPitchBend(value: number, instrumentId?: InstrumentId): void;
  setModWheel(value: number, instrumentId?: InstrumentId): void;
  setMasterVolume?(value: number): void;
  setDrumStep?(voiceIndex: number, stepIndex: number, velocity: number): void;
  getDrumPattern?(): number[][];
  getMeterData(): MeterData;
  on<K extends keyof EngineEvents>(
    event: K,
    handler: (payload: EngineEvents[K]) => void,
  ): () => void;
}

/**
 * Matches DemoFrameState from docs/ENGINE-API.md for deterministic seek rendering.
 */
export interface GalleryDemoHighlight {
  hoveredId: InstrumentId | null;
  clicking: boolean;
  cursorX: number; // 0..100 (% of 1920 stage width)
  cursorY: number; // 0..100 (% of 1080 stage height)
  visible: boolean;
}

export interface DemoFrameStateLike {
  timeSec: number;
  durationSec: number;
  bpm: number;
  beat: number;
  bar: number;
  step16: number;
  segmentIndex: number;
  instrumentId: InstrumentId | null;
  presetId: string | null;
  view: UIViewMode;
  params: Record<string, number>;
  activeNotes: number[];
  activePads: number[];
  pitchBend: number;
  modWheel: number;
  segmentProgress: number;
  galleryHighlight?: GalleryDemoHighlight | null;
}

export interface ArtManifestEntry {
  id: string;
  category: string;
  instrument: string;
  file: string;
  rawFile?: string;
  width: number;
  height: number;
  source: 'NB3' | 'code' | 'placeholder';
  placeholder: boolean;
  chromaKey?: number[] | null;
  prompt?: string | null;
  note?: string;
}

export interface ArtManifest {
  version: number;
  generatedAt: string;
  quotaStatus: string;
  summary: {
    total: number;
    NB3: number;
    code: number;
    placeholder: number;
  };
  assets: ArtManifestEntry[];
}
