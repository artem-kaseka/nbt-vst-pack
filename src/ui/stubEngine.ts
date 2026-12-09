// NBT VST PACK — Lightweight Stub Engine Adapter (fallback for standalone UI dev/tests)

import { INSTRUMENTS } from '@engine/registry';
import type { EngineEvents, InstrumentId, MeterData } from '@engine/types';
import type { EngineAdapter } from './types';

export function createStubEngine(): EngineAdapter {
  let activeInstrument: InstrumentId = 'orbital';
  const paramsByInst: Record<InstrumentId, Record<string, number>> = {} as Record<
    InstrumentId,
    Record<string, number>
  >;
  const presetByInst: Record<InstrumentId, string> = {} as Record<InstrumentId, string>;
  const notesByInst: Record<InstrumentId, Set<number>> = {} as Record<InstrumentId, Set<number>>;
  const drumPattern: number[][] = Array.from({ length: 8 }, (_, v) =>
    Array.from({ length: 16 }, (_, s) => {
      if (v === 0 && (s === 0 || s === 4 || s === 8 || s === 12)) return 0.95;
      if (v === 2 && (s === 4 || s === 12)) return 0.9;
      if (v === 4 && s % 2 === 0) return 0.7;
      return 0;
    }),
  );

  for (const id of Object.keys(INSTRUMENTS) as InstrumentId[]) {
    const spec = INSTRUMENTS[id];
    const map: Record<string, number> = {};
    for (const p of spec.params) map[p.id] = p.default;
    paramsByInst[id] = map;
    presetByInst[id] = spec.presets[0]?.id ?? '';
    notesByInst[id] = new Set();
  }

  const listeners = new Map<keyof EngineEvents, Set<(payload: never) => void>>();
  const emit = <K extends keyof EngineEvents>(event: K, payload: EngineEvents[K]) => {
    listeners.get(event)?.forEach((fn) => (fn as (p: EngineEvents[K]) => void)(payload));
  };

  const meter: MeterData = {
    peakL: 0,
    peakR: 0,
    rmsL: 0,
    rmsR: 0,
    activeVoices: 0,
    currentStep: -1,
    waveform: new Float32Array(256),
    spectrum: new Float32Array(128),
  };

  return {
    async init() {
      emit('ready', { sampleRate: 48000 });
    },
    isReady: () => true,
    getActiveInstrument: () => activeInstrument,
    setActiveInstrument(id) {
      activeInstrument = id;
      emit('instrumentChange', { instrumentId: id });
    },
    noteOn(note, velocity = 0.8, instrumentId = activeInstrument) {
      notesByInst[instrumentId].add(note);
      emit('noteOn', { instrumentId, note, velocity });
    },
    noteOff(note, instrumentId = activeInstrument) {
      notesByInst[instrumentId].delete(note);
      emit('noteOff', { instrumentId, note });
    },
    allNotesOff(instrumentId = activeInstrument) {
      for (const n of Array.from(notesByInst[instrumentId])) {
        notesByInst[instrumentId].delete(n);
        emit('noteOff', { instrumentId, note: n });
      }
    },
    getActiveNotes(instrumentId = activeInstrument) {
      return notesByInst[instrumentId];
    },
    setParam(paramId, value, instrumentId = activeInstrument) {
      paramsByInst[instrumentId][paramId] = value;
      emit('paramChange', { instrumentId, paramId, value });
    },
    getParam(paramId, instrumentId = activeInstrument) {
      return paramsByInst[instrumentId][paramId] ?? 0;
    },
    getAllParams(instrumentId = activeInstrument) {
      return { ...paramsByInst[instrumentId] };
    },
    loadPreset(presetId, instrumentId = activeInstrument) {
      const preset = INSTRUMENTS[instrumentId].presets.find((p) => p.id === presetId);
      if (!preset) return;
      presetByInst[instrumentId] = preset.id;
      Object.assign(paramsByInst[instrumentId], preset.params);
      emit('presetChange', { instrumentId, presetId });
    },
    getActivePreset(instrumentId = activeInstrument) {
      return presetByInst[instrumentId];
    },
    setPitchBend(value, instrumentId = activeInstrument) {
      emit('pitchBend', { instrumentId, value });
    },
    setModWheel(value, instrumentId = activeInstrument) {
      emit('modWheel', { instrumentId, value });
    },
    setDrumStep(voiceIndex, stepIndex, velocity) {
      if (drumPattern[voiceIndex]) drumPattern[voiceIndex][stepIndex] = velocity;
    },
    getDrumPattern() {
      return drumPattern;
    },
    getMeterData() {
      meter.activeVoices = notesByInst[activeInstrument].size;
      return meter;
    },
    on(event, handler) {
      let set = listeners.get(event);
      if (!set) {
        set = new Set();
        listeners.set(event, set);
      }
      set.add(handler as (payload: never) => void);
      return () => {
        set?.delete(handler as (payload: never) => void);
      };
    },
  };
}
