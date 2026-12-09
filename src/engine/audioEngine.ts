// NBT VST PACK — Real-Time AudioEngine Host
// Manages AudioContext, all 8 AudioWorklet instruments, master limiter bus,
// parameter state, presets, FOUNDRY drum pattern state, stereo metering, and event bus.

import {
  MASTER_PROCESSOR_NAME,
  MASTER_WORKLET_URL,
  PROCESSOR_NAMES,
  WORKLET_URLS,
} from '../dsp/worklets/workletUrls.ts';
import { clamp, clampParamValue } from './params.ts';
import {
  getDefaultParams,
  getParamSchema,
  INSTRUMENT_IDS,
  INSTRUMENTS,
} from './registry.ts';
import type { EngineEvents, InstrumentId, MeterData } from './types.ts';

type EventHandler<K extends keyof EngineEvents> = (payload: EngineEvents[K]) => void;

// Default FOUNDRY preset pattern mirrors (8 voices x 16 steps) so UI can read/edit before audio init
export const FOUNDRY_PRESET_PATTERNS: number[][][] = [
  [
    [1.0, 0, 0, 0, 0.92, 0, 0, 0.35, 0.96, 0, 0.55, 0, 0.92, 0, 0, 0.3],
    [0, 0, 0, 0.6, 0, 0, 0, 0, 0, 0, 0, 0.55, 0, 0, 0.65, 0],
    [0, 0, 0, 0, 0.95, 0, 0, 0, 0, 0, 0, 0, 0.98, 0, 0, 0.4],
    [0, 0, 0, 0, 0.72, 0, 0, 0, 0, 0, 0, 0, 0.78, 0, 0, 0],
    [0.85, 0.35, 0.65, 0.4, 0.8, 0.38, 0, 0.45, 0.85, 0.35, 0.68, 0.4, 0.8, 0.4, 0, 0.52],
    [0, 0, 0.55, 0, 0, 0, 0, 0, 0, 0.48, 0, 0, 0, 0, 0.6, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.55, 0.72, 0],
    [0, 0, 0, 0, 0, 0, 0.76, 0, 0, 0, 0, 0, 0, 0, 0.82, 0],
  ],
  [
    [1.0, 0, 0, 0.5, 0, 0, 0.85, 0, 0, 0, 0.95, 0, 0, 0, 0.45, 0],
    [0, 0, 0.5, 0, 0, 0, 0, 0.65, 0, 0.55, 0, 0, 0, 0, 0, 0.6],
    [0, 0, 0, 0, 1.0, 0, 0, 0.35, 0, 0.4, 0, 0, 0.95, 0, 0, 0],
    [0, 0, 0, 0, 0.6, 0, 0, 0, 0, 0, 0, 0, 0.82, 0, 0, 0],
    [0.8, 0.45, 0.75, 0.45, 0.85, 0.45, 0.72, 0.45, 0.8, 0.45, 0.75, 0.45, 0.85, 0.45, 0, 0.55],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.65, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.65, 0, 0.75],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.85, 0],
  ],
  [
    [1.0, 0, 0, 0, 1.0, 0, 0, 0, 1.0, 0, 0, 0, 1.0, 0, 0.55, 0],
    [0, 0, 0, 0, 0, 0, 0.6, 0, 0, 0, 0, 0, 0, 0, 0.6, 0],
    [0, 0, 0, 0, 0.75, 0, 0, 0, 0, 0, 0, 0, 0.85, 0, 0, 0],
    [0, 0, 0, 0, 0.95, 0, 0, 0, 0, 0, 0, 0, 0.95, 0, 0, 0.5],
    [0.45, 0.45, 0.8, 0.45, 0.45, 0.45, 0.8, 0.45, 0.45, 0.45, 0.8, 0.45, 0.45, 0.45, 0, 0.5],
    [0, 0, 0, 0.7, 0, 0, 0, 0, 0, 0, 0.72, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0.68, 0, 0, 0, 0, 0, 0, 0, 0.75],
    [0, 0, 0.78, 0, 0, 0, 0, 0, 0, 0, 0.78, 0, 0, 0, 0.85, 0],
  ],
  [
    [0.95, 0, 0, 0, 0, 0, 0.78, 0, 0.92, 0, 0, 0, 0, 0, 0.6, 0],
    [0, 0, 0, 0.75, 0, 0, 0, 0, 0, 0, 0.72, 0, 0, 0.6, 0, 0],
    [0, 0, 0, 0, 0.88, 0, 0, 0, 0, 0, 0, 0, 0.9, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.72, 0, 0, 0],
    [0.7, 0, 0.55, 0.35, 0.7, 0, 0.55, 0.35, 0.7, 0, 0.55, 0.35, 0.7, 0, 0.55, 0.45],
    [0, 0.6, 0, 0, 0, 0.55, 0, 0, 0, 0.62, 0, 0, 0, 0, 0, 0.55],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.7, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0.62, 0, 0, 0, 0, 0, 0, 0, 0],
  ],
];

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private initPromise: Promise<void> | null = null;
  private ready = false;

  private masterNode: AudioWorkletNode | null = null;
  private instrumentNodes = new Map<InstrumentId, AudioWorkletNode>();
  private analyserL: AnalyserNode | null = null;
  private analyserR: AnalyserNode | null = null;
  private analyserMaster: AnalyserNode | null = null;

  private activeInstrument: InstrumentId = 'orbital';
  private masterVolume = 0.95;

  private paramState = new Map<InstrumentId, Record<string, number>>();
  private activePresets = new Map<InstrumentId, string>();
  private activeNotes = new Map<InstrumentId, Set<number>>();
  private voiceCounts = new Map<InstrumentId, number>();
  private currentSteps = new Map<InstrumentId, number>();
  private foundryPattern: number[][] = FOUNDRY_PRESET_PATTERNS[0].map((r) => r.slice());

  // Pre-allocated meter buffers for zero-GC 60fps UI scopes/meters
  private timeBufL = new Float32Array(256);
  private timeBufR = new Float32Array(256);
  private freqBuf = new Uint8Array(128);
  private meterData: MeterData = {
    peakL: 0,
    peakR: 0,
    rmsL: 0,
    rmsR: 0,
    activeVoices: 0,
    currentStep: -1,
    waveform: new Float32Array(256),
    spectrum: new Float32Array(128),
  };

  private listeners = new Map<keyof EngineEvents, Set<EventHandler<any>>>();

  constructor() {
    for (const id of INSTRUMENT_IDS) {
      const spec = INSTRUMENTS[id];
      const defaults = getDefaultParams(id);
      const firstPreset = spec.presets[0];
      const merged = firstPreset ? { ...defaults, ...firstPreset.params } : defaults;
      this.paramState.set(id, merged);
      this.activePresets.set(id, firstPreset ? firstPreset.id : 'default');
      this.activeNotes.set(id, new Set());
      this.voiceCounts.set(id, 0);
      this.currentSteps.set(id, -1);
    }
  }

  public isReady(): boolean {
    return this.ready;
  }

  public getContext(): AudioContext | null {
    return this.ctx;
  }

  public async init(): Promise<void> {
    if (this.ready && this.ctx) {
      if (this.ctx.state === 'suspended') {
        await this.ctx.resume();
      }
      return;
    }
    if (this.initPromise) {
      await this.initPromise;
      if (this.ctx && this.ctx.state === 'suspended') {
        await this.ctx.resume();
      }
      return;
    }

    this.initPromise = this._doInit();
    try {
      await this.initPromise;
    } catch (err) {
      this.initPromise = null;
      throw err;
    }
  }

  private async _doInit(): Promise<void> {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx({ latencyHint: 'interactive' });
    this.ctx = ctx;

    // Load master + all 8 instrument AudioWorklet modules in parallel
    await Promise.all([
      ctx.audioWorklet.addModule(MASTER_WORKLET_URL),
      ...INSTRUMENT_IDS.map((id) => ctx.audioWorklet.addModule(WORKLET_URLS[id])),
    ]);

    const masterNode = new AudioWorkletNode(ctx, MASTER_PROCESSOR_NAME, {
      numberOfInputs: 1,
      numberOfOutputs: 1,
      outputChannelCount: [2],
    });
    masterNode.port.postMessage({ type: 'volume', value: this.masterVolume });
    this.masterNode = masterNode;

    // Stereo metering taps off master output
    const splitter = ctx.createChannelSplitter(2);
    const analyserL = ctx.createAnalyser();
    const analyserR = ctx.createAnalyser();
    const analyserMaster = ctx.createAnalyser();
    analyserL.fftSize = 512;
    analyserR.fftSize = 512;
    analyserMaster.fftSize = 256;
    analyserMaster.smoothingTimeConstant = 0.78;

    masterNode.connect(ctx.destination);
    masterNode.connect(splitter);
    masterNode.connect(analyserMaster);
    splitter.connect(analyserL, 0);
    splitter.connect(analyserR, 1);

    this.analyserL = analyserL;
    this.analyserR = analyserR;
    this.analyserMaster = analyserMaster;

    // Instantiate all 8 instrument worklet nodes and sync their state
    for (const id of INSTRUMENT_IDS) {
      const node = new AudioWorkletNode(ctx, PROCESSOR_NAMES[id], {
        numberOfInputs: 0,
        numberOfOutputs: 1,
        outputChannelCount: [2],
      });
      node.connect(masterNode);

      const params = this.paramState.get(id)!;
      node.port.postMessage({ type: 'params', params });

      if (id === 'foundry') {
        for (let v = 0; v < 8; v++) {
          for (let s = 0; s < 16; s++) {
            node.port.postMessage({
              type: 'drumStep',
              voiceIndex: v,
              stepIndex: s,
              velocity: this.foundryPattern[v][s],
            });
          }
        }
      }

      node.port.onmessage = (e) => {
        const msg = e.data;
        if (!msg || msg.type !== 'telemetry') return;
        if (typeof msg.activeVoices === 'number') {
          this.voiceCounts.set(id, msg.activeVoices);
        }
        if (typeof msg.currentStep === 'number') {
          const prev = this.currentSteps.get(id);
          if (prev !== msg.currentStep) {
            this.currentSteps.set(id, msg.currentStep);
            this.emit('step', { instrumentId: id, step: msg.currentStep });
          }
        }
      };

      this.instrumentNodes.set(id, node);
    }

    if (ctx.state === 'suspended') {
      await ctx.resume().catch(() => {});
    }

    this.ready = true;
    this.emit('ready', { sampleRate: ctx.sampleRate });
  }

  public getActiveInstrument(): InstrumentId {
    return this.activeInstrument;
  }

  public setActiveInstrument(id: InstrumentId, options?: { keepPreviousNotes?: boolean }): void {
    if (this.activeInstrument === id) return;
    const prev = this.activeInstrument;
    if (!options?.keepPreviousNotes) {
      this.allNotesOff(prev);
      // Pause sequencer on previous instrument so switching away doesn't keep drums/acid running unexpectedly
      const prevParams = this.paramState.get(prev);
      if (prevParams && 'playing' in prevParams && prevParams.playing >= 0.5) {
        this.setParam('playing', 0, prev);
      }
    }
    this.activeInstrument = id;
    this.emit('instrumentChange', { instrumentId: id });
  }

  public noteOn(note: number, velocity = 0.8, instrumentId: InstrumentId = this.activeInstrument): void {
    const n = clamp(Math.round(note), 0, 127);
    const v = clamp(velocity, 0.01, 1);

    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }

    const noteSet = this.activeNotes.get(instrumentId)!;
    noteSet.add(n);

    const node = this.instrumentNodes.get(instrumentId);
    if (node) {
      node.port.postMessage({ type: 'noteOn', note: n, velocity: v });
    }
    this.emit('noteOn', { instrumentId, note: n, velocity: v });
  }

  public noteOff(note: number, instrumentId: InstrumentId = this.activeInstrument): void {
    const n = clamp(Math.round(note), 0, 127);
    const noteSet = this.activeNotes.get(instrumentId)!;
    noteSet.delete(n);

    const node = this.instrumentNodes.get(instrumentId);
    if (node) {
      node.port.postMessage({ type: 'noteOff', note: n });
    }
    this.emit('noteOff', { instrumentId, note: n });
  }

  public allNotesOff(instrumentId?: InstrumentId): void {
    const targets = instrumentId ? [instrumentId] : INSTRUMENT_IDS;
    for (const id of targets) {
      const noteSet = this.activeNotes.get(id)!;
      const held = Array.from(noteSet);
      noteSet.clear();
      const node = this.instrumentNodes.get(id);
      if (node) {
        node.port.postMessage({ type: 'allNotesOff' });
      }
      for (const n of held) {
        this.emit('noteOff', { instrumentId: id, note: n });
      }
    }
  }

  public getActiveNotes(instrumentId: InstrumentId = this.activeInstrument): ReadonlySet<number> {
    return this.activeNotes.get(instrumentId)!;
  }

  public setParam(
    paramId: string,
    value: number,
    instrumentId: InstrumentId = this.activeInstrument
  ): void {
    const schema = getParamSchema(instrumentId, paramId);
    const clamped = schema ? clampParamValue(schema, value) : value;
    const state = this.paramState.get(instrumentId)!;
    state[paramId] = clamped;

    if (instrumentId === 'foundry' && paramId === 'pattern') {
      const pIdx = clamp(Math.round(clamped), 0, FOUNDRY_PRESET_PATTERNS.length - 1);
      this.foundryPattern = FOUNDRY_PRESET_PATTERNS[pIdx].map((r) => r.slice());
    }

    const node = this.instrumentNodes.get(instrumentId);
    if (node) {
      node.port.postMessage({ type: 'param', paramId, value: clamped });
    }
    this.emit('paramChange', { instrumentId, paramId, value: clamped });
  }

  public getParam(paramId: string, instrumentId: InstrumentId = this.activeInstrument): number {
    const state = this.paramState.get(instrumentId)!;
    return state[paramId] ?? 0;
  }

  public getAllParams(instrumentId: InstrumentId = this.activeInstrument): Record<string, number> {
    return { ...this.paramState.get(instrumentId)! };
  }

  public loadPreset(presetId: string, instrumentId: InstrumentId = this.activeInstrument): void {
    const spec = INSTRUMENTS[instrumentId];
    const preset = spec.presets.find((p) => p.id === presetId);
    if (!preset) return;

    const state = this.paramState.get(instrumentId)!;
    const updated: Record<string, number> = { ...getDefaultParams(instrumentId) };
    for (const [k, v] of Object.entries(preset.params)) {
      const schema = getParamSchema(instrumentId, k);
      updated[k] = schema ? clampParamValue(schema, v) : v;
    }
    Object.assign(state, updated);
    this.activePresets.set(instrumentId, preset.id);

    if (instrumentId === 'foundry' && typeof updated.pattern === 'number') {
      const pIdx = clamp(Math.round(updated.pattern), 0, FOUNDRY_PRESET_PATTERNS.length - 1);
      this.foundryPattern = FOUNDRY_PRESET_PATTERNS[pIdx].map((r) => r.slice());
    }

    const node = this.instrumentNodes.get(instrumentId);
    if (node) {
      node.port.postMessage({ type: 'params', params: updated });
    }

    for (const [paramId, value] of Object.entries(updated)) {
      this.emit('paramChange', { instrumentId, paramId, value });
    }
    this.emit('presetChange', { instrumentId, presetId: preset.id });
  }

  public getActivePreset(instrumentId: InstrumentId = this.activeInstrument): string {
    return this.activePresets.get(instrumentId) ?? INSTRUMENTS[instrumentId].presets[0].id;
  }

  public setPitchBend(value: number, instrumentId: InstrumentId = this.activeInstrument): void {
    const clamped = clamp(value, -1, 1);
    const node = this.instrumentNodes.get(instrumentId);
    if (node) {
      node.port.postMessage({ type: 'pitchBend', value: clamped });
    }
    this.emit('pitchBend', { instrumentId, value: clamped });
  }

  public setModWheel(value: number, instrumentId: InstrumentId = this.activeInstrument): void {
    const clamped = clamp(value, 0, 1);
    const node = this.instrumentNodes.get(instrumentId);
    if (node) {
      node.port.postMessage({ type: 'modWheel', value: clamped });
    }
    this.emit('modWheel', { instrumentId, value: clamped });
  }

  public setMasterVolume(value: number): void {
    this.masterVolume = clamp(value, 0, 1.5);
    if (this.masterNode) {
      this.masterNode.port.postMessage({ type: 'volume', value: this.masterVolume });
    }
  }

  public getMasterVolume(): number {
    return this.masterVolume;
  }

  public setDrumStep(voiceIndex: number, stepIndex: number, velocity: number): void {
    const v = clamp(Math.round(voiceIndex), 0, 7);
    const s = clamp(Math.round(stepIndex), 0, 15);
    const vel = clamp(velocity, 0, 1);
    this.foundryPattern[v][s] = vel;
    const node = this.instrumentNodes.get('foundry');
    if (node) {
      node.port.postMessage({ type: 'drumStep', voiceIndex: v, stepIndex: s, velocity: vel });
    }
  }

  public getDrumPattern(): number[][] {
    return this.foundryPattern.map((row) => row.slice());
  }

  /** Fast, allocation-free getter for 60 fps UI scopes, FFT, VU meters, and step indicators. */
  public getMeterData(): MeterData {
    const md = this.meterData;
    md.activeVoices = this.voiceCounts.get(this.activeInstrument) ?? 0;
    md.currentStep = this.currentSteps.get(this.activeInstrument) ?? -1;

    if (!this.analyserL || !this.analyserR || !this.analyserMaster) {
      md.peakL = 0;
      md.peakR = 0;
      md.rmsL = 0;
      md.rmsR = 0;
      md.waveform.fill(0);
      md.spectrum.fill(0);
      return md;
    }

    this.analyserL.getFloatTimeDomainData(this.timeBufL);
    this.analyserR.getFloatTimeDomainData(this.timeBufR);
    this.analyserMaster.getByteFrequencyData(this.freqBuf);

    let peakL = 0, peakR = 0, sumL = 0, sumR = 0;
    const len = this.timeBufL.length;
    for (let i = 0; i < len; i++) {
      const l = this.timeBufL[i];
      const r = this.timeBufR[i];
      const al = Math.abs(l);
      const ar = Math.abs(r);
      if (al > peakL) peakL = al;
      if (ar > peakR) peakR = ar;
      sumL += l * l;
      sumR += r * r;
      md.waveform[i] = (l + r) * 0.5;
    }

    md.peakL = peakL;
    md.peakR = peakR;
    md.rmsL = Math.sqrt(sumL / len);
    md.rmsR = Math.sqrt(sumR / len);

    for (let i = 0; i < this.freqBuf.length; i++) {
      md.spectrum[i] = this.freqBuf[i] / 255;
    }

    return md;
  }

  public emitMidiStatus(connected: boolean, devices: string[]): void {
    this.emit('midiStatus', { connected, devices });
  }

  public on<K extends keyof EngineEvents>(event: K, handler: EventHandler<K>): () => void {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    set.add(handler);
    return () => {
      set?.delete(handler);
    };
  }

  private emit<K extends keyof EngineEvents>(event: K, payload: EngineEvents[K]): void {
    const set = this.listeners.get(event);
    if (!set) return;
    for (const fn of set) {
      try {
        fn(payload);
      } catch {
        // Isolate subscriber errors from audio control path
      }
    }
  }

  public async dispose(): Promise<void> {
    this.allNotesOff();
    for (const node of this.instrumentNodes.values()) {
      node.disconnect();
    }
    this.instrumentNodes.clear();
    if (this.masterNode) {
      this.masterNode.disconnect();
      this.masterNode = null;
    }
    if (this.ctx) {
      await this.ctx.close();
      this.ctx = null;
    }
    this.ready = false;
    this.initPromise = null;
  }
}

export function createAudioEngine(): AudioEngine {
  return new AudioEngine();
}
