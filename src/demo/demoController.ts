// NBT VST PACK — Deterministic Demo Controller (owned by lead)
// Connects /?demo=1 and /?demo=1&render=audio to DEFAULT_DEMO_TIMELINE,
// OfflineAudioContext WAV rendering, real-PCM scope/VU telemetry, and NbtAppShell.

import {
  DEFAULT_DEMO_TIMELINE,
  downloadWavBlob,
  evaluateDemoAt,
  renderDemoToWav,
} from '@engine/index';
import type {
  DemoFrameState,
  DemoTimeline,
  MeterData,
  OfflineRenderResult,
} from '@engine/index';
import { preloadAllArt } from '@ui/index';
import type { NbtAppShell } from '@ui/index';

export interface DemoGlobalApi {
  ready: boolean;
  duration: number;
  bpm: number;
  timeline: DemoTimeline;
  seek: (timeSec: number) => DemoFrameState;
  renderOfflineAudio: (options?: {
    sampleRate?: number;
    download?: boolean;
  }) => Promise<OfflineRenderResult>;
  hasAudioTelemetry: () => boolean;
}

declare global {
  interface Window {
    __demo?: DemoGlobalApi;
  }
}

// Precomputed 256-point Hann window + trig tables for fast exact 128-bin real DFT
const FFT_N = 256;
const HALF_N = 128;
const HANN = new Float32Array(FFT_N);
const COS_TABLE = new Float32Array(HALF_N * FFT_N);
const SIN_TABLE = new Float32Array(HALF_N * FFT_N);

for (let n = 0; n < FFT_N; n++) {
  HANN[n] = 0.5 * (1 - Math.cos((2 * Math.PI * n) / (FFT_N - 1)));
}
for (let k = 0; k < HALF_N; k++) {
  const base = k * FFT_N;
  const freq = (2 * Math.PI * k) / FFT_N;
  for (let n = 0; n < FFT_N; n++) {
    COS_TABLE[base + n] = Math.cos(freq * n);
    SIN_TABLE[base + n] = Math.sin(freq * n);
  }
}

export class DemoController {
  private readonly ui: NbtAppShell;
  private readonly timeline: DemoTimeline;
  private pcmLeft: Float32Array | null = null;
  private pcmRight: Float32Array | null = null;
  private pcmSampleRate = 48000;
  private readonly waveformBuf = new Float32Array(FFT_N);
  private readonly spectrumBuf = new Float32Array(HALF_N);
  private ready = false;

  constructor(ui: NbtAppShell, timeline: DemoTimeline = DEFAULT_DEMO_TIMELINE) {
    this.ui = ui;
    this.timeline = timeline;
  }

  async init(options: { autoRenderAudio?: boolean; autoDownload?: boolean } = {}): Promise<DemoGlobalApi> {
    this.ui.setDemoMode(true);
    await preloadAllArt();

    const api: DemoGlobalApi = {
      ready: false,
      duration: this.timeline.durationSec,
      bpm: this.timeline.bpm,
      timeline: this.timeline,
      seek: (timeSec: number) => this.seek(timeSec),
      renderOfflineAudio: (opts) => this.renderOfflineAudio(opts),
      hasAudioTelemetry: () => this.pcmLeft !== null,
    };

    window.__demo = api;

    // Render initial frame at t = 0
    this.seek(0);

    if (options.autoRenderAudio) {
      await this.renderOfflineAudio({
        sampleRate: 48000,
        download: options.autoDownload ?? true,
      });
      // Re-seek frame 0 with real telemetry now cached
      this.seek(0);
    }

    this.ready = true;
    api.ready = true;
    return api;
  }

  async renderOfflineAudio(
    options: { sampleRate?: number; download?: boolean } = {},
  ): Promise<OfflineRenderResult> {
    const sampleRate = options.sampleRate ?? 48000;
    const result = await renderDemoToWav(this.timeline, { sampleRate });
    // Cache rendered PCM channels so seek(t) drives scopes/meters from real DSP output
    this.pcmLeft = result.audioBuffer.getChannelData(0);
    this.pcmRight =
      result.audioBuffer.numberOfChannels > 1
        ? result.audioBuffer.getChannelData(1)
        : this.pcmLeft;
    this.pcmSampleRate = result.sampleRate;

    if (options.download) {
      downloadWavBlob(result.blob, 'nbt-vst-pack-demo.wav');
    }
    return result;
  }

  seek(timeSec: number): DemoFrameState {
    const frame = evaluateDemoAt(this.timeline, timeSec);
    const meterOverride = this.extractMeterAt(frame);
    this.ui.applyDemoFrame(frame, meterOverride);
    return frame;
  }

  private extractMeterAt(frame: DemoFrameState): Partial<MeterData> {
    if (!this.pcmLeft || !this.pcmRight) {
      return {
        currentStep: frame.step16,
        activeVoices: frame.activeNotes.length || frame.activePads.length,
      };
    }

    const left = this.pcmLeft;
    const right = this.pcmRight;
    const total = left.length;
    const center = Math.floor(frame.timeSec * this.pcmSampleRate);

    // Compute peak & RMS over a 1/30s (33ms) ballistics window ending at current frame
    const winLen = Math.floor(this.pcmSampleRate * 0.035);
    const winStart = Math.max(0, center - winLen);
    const winEnd = Math.min(total, center + 128);

    let peakL = 0;
    let peakR = 0;
    let sumSqL = 0;
    let sumSqR = 0;
    const count = Math.max(1, winEnd - winStart);

    for (let i = winStart; i < winEnd; i++) {
      const l = left[i];
      const r = right[i];
      const al = Math.abs(l);
      const ar = Math.abs(r);
      if (al > peakL) peakL = al;
      if (ar > peakR) peakR = ar;
      sumSqL += l * l;
      sumSqR += r * r;
    }

    const rmsL = Math.sqrt(sumSqL / count);
    const rmsR = Math.sqrt(sumSqR / count);

    // Extract 256-sample waveform slice centered around frame time (2x decimation for readable ~10.6ms scope trace)
    const stride = 2;
    const startIdx = Math.max(0, Math.min(total - FFT_N * stride, center - (FFT_N * stride) / 2));
    for (let i = 0; i < FFT_N; i++) {
      const idx = startIdx + i * stride;
      this.waveformBuf[i] = idx >= 0 && idx < total ? 0.5 * (left[idx] + right[idx]) : 0;
    }

    // Compute 128-bin normalized magnitude spectrum from Hann-windowed waveform
    const windowed = new Float32Array(FFT_N);
    for (let n = 0; n < FFT_N; n++) {
      windowed[n] = this.waveformBuf[n] * HANN[n];
    }
    for (let k = 0; k < HALF_N; k++) {
      const base = k * FFT_N;
      let re = 0;
      let im = 0;
      for (let n = 0; n < FFT_N; n++) {
        const x = windowed[n];
        re += x * COS_TABLE[base + n];
        im -= x * SIN_TABLE[base + n];
      }
      const mag = Math.sqrt(re * re + im * im) / (FFT_N * 0.25);
      // Log-scaled normalized display magnitude (0..1)
      const db = mag > 1e-5 ? 20 * Math.log10(mag) : -100;
      this.spectrumBuf[k] = Math.max(0, Math.min(1, (db + 58) / 58));
    }

    return {
      peakL,
      peakR,
      rmsL,
      rmsR,
      activeVoices: frame.activeNotes.length || frame.activePads.length,
      currentStep: frame.step16,
      waveform: this.waveformBuf,
      spectrum: this.spectrumBuf,
    };
  }

  isReady(): boolean {
    return this.ready;
  }
}
