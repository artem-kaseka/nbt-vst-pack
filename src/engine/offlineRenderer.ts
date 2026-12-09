// NBT VST PACK — Deterministic Offline Audio Renderer (OfflineAudioContext + Same AudioWorklets -> WAV)
// Renders the entire DemoTimeline (or any single instrument) sample-accurately using the exact same
// AudioWorkletProcessors used in live playback, and encodes a standard 16-bit PCM stereo WAV.

import {
  MASTER_PROCESSOR_NAME,
  MASTER_WORKLET_URL,
  PROCESSOR_NAMES,
  WORKLET_URLS,
} from '../dsp/worklets/workletUrls.ts';
import type { DemoTimeline } from './demoTimeline.ts';
import { getDefaultParams, INSTRUMENT_IDS, INSTRUMENTS } from './registry.ts';
import type { InstrumentId, ScheduledWorkletEvent } from './types.ts';

export interface OfflineRenderOptions {
  sampleRate?: number;
  masterVolume?: number;
  onProgress?: (stage: string, fraction: number) => void;
}

export interface OfflineRenderResult {
  wavBuffer: ArrayBuffer;
  blob: Blob;
  audioBuffer: AudioBuffer;
  durationSec: number;
  sampleRate: number;
  peakLinear: number;
  peakDb: number;
  rmsDb: number;
}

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

interface StemWindow {
  startSec: number;
  endSec: number;
  gain: number;
  ringTail: boolean;
}

/** Build per-instrument sample-accurate ScheduledWorkletEvent arrays AND GainNode stem windows. */
export function buildScheduleAndGains(
  timeline: DemoTimeline,
  sampleRate: number
): {
  eventsMap: Map<InstrumentId, ScheduledWorkletEvent[]>;
  gainWindows: Map<InstrumentId, StemWindow[]>;
} {
  const eventsMap = new Map<InstrumentId, ScheduledWorkletEvent[]>();
  const gainWindows = new Map<InstrumentId, StemWindow[]>();
  for (const id of INSTRUMENT_IDS) {
    eventsMap.set(id, [{ frame: 0, type: 'gate', value: 1 }]);
    gainWindows.set(id, []);
  }

  const beatToFrame = (b: number) => Math.max(0, Math.round(b * timeline.beatSec * sampleRate));

  const scheduleBlock = (
    instrumentId: InstrumentId,
    presetId: string,
    startBeat: number,
    durationBeats: number,
    notes: Array<{ note: number; velocity: number; startBeat: number; durationBeats: number }>,
    automations: Array<{ paramId: string; points: Array<{ beat: number; value: number }> }>,
    gain: number,
    ringTail: boolean,
    modWheel?: Array<{ beat: number; value: number }>,
    pitchBend?: Array<{ beat: number; value: number }>
  ) => {
    const events = eventsMap.get(instrumentId)!;
    const windows = gainWindows.get(instrumentId)!;
    const segStartFrame = beatToFrame(startBeat);
    const segEndFrame = beatToFrame(startBeat + durationBeats);
    const prepFrame = Math.max(0, segStartFrame - 96);

    if (segStartFrame > 0) {
      events.push({ frame: prepFrame, type: 'allNotesOff' });
    }
    const spec = INSTRUMENTS[instrumentId];
    const preset = spec.presets.find((p) => p.id === presetId) ?? spec.presets[0];
    const presetParams = {
      ...getDefaultParams(instrumentId),
      ...(preset ? preset.params : {}),
    };
    for (const [paramId, value] of Object.entries(presetParams)) {
      events.push({ frame: prepFrame, type: 'param', paramId, value });
    }

    for (const n of notes) {
      const onFrame = beatToFrame(startBeat + n.startBeat);
      const offFrame = Math.min(segEndFrame - 48, beatToFrame(startBeat + n.startBeat + n.durationBeats));
      events.push({ frame: onFrame, type: 'noteOn', note: n.note, velocity: n.velocity });
      if (offFrame > onFrame) {
        events.push({ frame: offFrame, type: 'noteOff', note: n.note });
      }
    }

    for (const auto of automations) {
      const stepBeats = 0.04;
      for (let b = 0; b <= durationBeats + 1e-4; b += stepBeats) {
        const clampedB = Math.min(durationBeats, b);
        const val = interpolateCurve(auto.points, clampedB);
        events.push({
          frame: beatToFrame(startBeat + clampedB),
          type: 'param',
          paramId: auto.paramId,
          value: val,
        });
      }
    }

    if (modWheel) {
      for (let b = 0; b <= durationBeats; b += 0.05) {
        events.push({ frame: beatToFrame(startBeat + b), type: 'modWheel', value: interpolateCurve(modWheel, b) });
      }
    }
    if (pitchBend) {
      for (let b = 0; b <= durationBeats; b += 0.05) {
        events.push({ frame: beatToFrame(startBeat + b), type: 'pitchBend', value: interpolateCurve(pitchBend, b) });
      }
    }

    if (!ringTail) {
      events.push({ frame: Math.max(segStartFrame, segEndFrame - 48), type: 'allNotesOff' });
    }

    windows.push({
      startSec: startBeat * timeline.beatSec,
      endSec: (startBeat + durationBeats) * timeline.beatSec,
      gain,
      ringTail,
    });
  };

  for (const seg of timeline.segments) {
    if (seg.useFinaleTrack) continue;

    const ringTail = seg.view === 'endcard' || seg.view === 'gallery';
    scheduleBlock(
      seg.instrumentId,
      seg.presetId,
      seg.startBeat,
      seg.durationBeats,
      seg.notes,
      seg.automations,
      seg.heroGain ?? 1.0,
      ringTail,
      seg.modWheel,
      seg.pitchBend
    );

    if (seg.secondaryInstrumentId && seg.secondaryNotes) {
      scheduleBlock(
        seg.secondaryInstrumentId,
        'temple-bell',
        seg.startBeat,
        seg.durationBeats,
        seg.secondaryNotes,
        [],
        0.52,
        ringTail
      );
    }

    if (seg.backingLayers) {
      for (const layer of seg.backingLayers) {
        scheduleBlock(
          layer.instrumentId,
          layer.presetId,
          seg.startBeat,
          seg.durationBeats,
          layer.notes,
          layer.automations ?? [],
          layer.gain,
          ringTail
        );
      }
    }
  }

  // Schedule continuous ALL-8 Symphonic Finale tracks seamlessly across rapid visual cuts!
  for (const track of timeline.finaleTracks ?? []) {
    scheduleBlock(
      track.instrumentId,
      track.presetId,
      track.startBeat,
      track.durationBeats,
      track.notes,
      track.automations,
      track.gain,
      false
    );
  }

  for (const events of eventsMap.values()) {
    events.sort((a, b) => a.frame - b.frame);
  }
  for (const windows of gainWindows.values()) {
    windows.sort((a, b) => a.startSec - b.startSec);
  }

  return { eventsMap, gainWindows };
}

/** Build per-instrument sample-accurate ScheduledWorkletEvent arrays from a DemoTimeline. */
export function buildScheduleFromTimeline(
  timeline: DemoTimeline,
  sampleRate: number
): Map<InstrumentId, ScheduledWorkletEvent[]> {
  return buildScheduleAndGains(timeline, sampleRate).eventsMap;
}

function sendScheduleAndWaitAck(node: AudioWorkletNode, events: ScheduledWorkletEvent[]): Promise<void> {
  return new Promise((resolve) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve();
      }
    }, 300);

    node.port.onmessage = (e) => {
      if (e.data && e.data.type === 'scheduleAck' && !settled) {
        settled = true;
        clearTimeout(timer);
        resolve();
      }
    };
    node.port.postMessage({ type: 'schedule', events });
  });
}

/** Encode stereo Float32 channels into a standard 16-bit PCM WAV ArrayBuffer (with gentle end fade). */
export function encodeWav16(
  left: Float32Array,
  right: Float32Array,
  sampleRate: number,
  options?: { fadeOutSec?: number }
): { wavBuffer: ArrayBuffer; peakLinear: number; peakDb: number; rmsDb: number } {
  const numFrames = left.length;
  const numChannels = 2;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = numFrames * blockAlign;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true);  // AudioFormat = PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true); // BitsPerSample
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  const fadeSamples = Math.min(
    numFrames,
    Math.round((options?.fadeOutSec ?? 0.25) * sampleRate)
  );
  const fadeStart = numFrames - fadeSamples;

  let peak = 0;
  let sumSq = 0;
  let offset = 44;

  for (let i = 0; i < numFrames; i++) {
    let gain = 1;
    if (fadeSamples > 0 && i >= fadeStart) {
      const p = (numFrames - i) / fadeSamples;
      gain = p * p;
    }

    const l = Math.max(-1, Math.min(1, (Number.isFinite(left[i]) ? left[i] : 0) * gain));
    const r = Math.max(-1, Math.min(1, (Number.isFinite(right[i]) ? right[i] : 0) * gain));

    const al = Math.abs(l);
    const ar = Math.abs(r);
    if (al > peak) peak = al;
    if (ar > peak) peak = ar;
    sumSq += 0.5 * (l * l + r * r);

    const il = l < 0 ? Math.round(l * 32768) : Math.round(l * 32767);
    const ir = r < 0 ? Math.round(r * 32768) : Math.round(r * 32767);
    view.setInt16(offset, Math.max(-32768, Math.min(32767, il)), true);
    view.setInt16(offset + 2, Math.max(-32768, Math.min(32767, ir)), true);
    offset += 4;
  }

  const rms = Math.sqrt(sumSq / Math.max(1, numFrames));
  const peakDb = peak > 1e-9 ? 20 * Math.log10(peak) : -120;
  const rmsDb = rms > 1e-9 ? 20 * Math.log10(rms) : -120;

  return { wavBuffer: buffer, peakLinear: peak, peakDb, rmsDb };
}

/** Render an entire DemoTimeline offline through OfflineAudioContext running the exact same AudioWorklets. */
export async function renderDemoToWav(
  timeline: DemoTimeline,
  options: OfflineRenderOptions = {}
): Promise<OfflineRenderResult> {
  const sampleRate = options.sampleRate ?? 48000;
  const masterVolume = options.masterVolume ?? 0.96;
  const totalFrames = Math.ceil(timeline.durationSec * sampleRate);

  options.onProgress?.('Initializing OfflineAudioContext', 0.05);
  const offlineCtx = new OfflineAudioContext(2, totalFrames, sampleRate);

  // Load master + all 8 instrument worklet modules
  options.onProgress?.('Loading AudioWorklet DSP engines', 0.15);
  await Promise.all([
    offlineCtx.audioWorklet.addModule(MASTER_WORKLET_URL),
    ...INSTRUMENT_IDS.map((id) => offlineCtx.audioWorklet.addModule(WORKLET_URLS[id])),
  ]);

  const masterNode = new AudioWorkletNode(offlineCtx, MASTER_PROCESSOR_NAME, {
    numberOfInputs: 1,
    numberOfOutputs: 1,
    outputChannelCount: [2],
  });
  masterNode.port.postMessage({ type: 'volume', value: masterVolume });
  masterNode.connect(offlineCtx.destination);

  const { eventsMap, gainWindows } = buildScheduleAndGains(timeline, sampleRate);
  const ackPromises: Promise<void>[] = [];

  options.onProgress?.('Scheduling sample-accurate timeline events', 0.3);
  for (const id of INSTRUMENT_IDS) {
    const node = new AudioWorkletNode(offlineCtx, PROCESSOR_NAMES[id], {
      numberOfInputs: 0,
      numberOfOutputs: 1,
      outputChannelCount: [2],
    });
    const stemGain = offlineCtx.createGain();
    stemGain.gain.setValueAtTime(0, 0);

    // Apply click-free stem gain envelopes with subtle natural reverb tail release
    const windows = gainWindows.get(id) ?? [];
    let prevScheduledGain = 0;
    for (let i = 0; i < windows.length; i++) {
      const w = windows[i];
      const next = windows[i + 1];
      const fadeInEnd = Math.min(w.endSec, w.startSec + 0.015);
      if (w.startSec <= 0.001) {
        stemGain.gain.setValueAtTime(w.gain, 0);
      } else {
        stemGain.gain.setValueAtTime(prevScheduledGain, Math.max(0, w.startSec - 0.001));
        stemGain.gain.linearRampToValueAtTime(w.gain, fadeInEnd);
      }

      const contiguousNext = next && next.startSec - w.endSec < 0.05;
      if (contiguousNext) {
        stemGain.gain.setValueAtTime(w.gain, Math.max(fadeInEnd, w.endSec - 0.015));
        prevScheduledGain = w.gain;
      } else if (!w.ringTail) {
        const tailEnd = next
          ? Math.min(next.startSec - 0.015, w.endSec + 0.28)
          : Math.min(timeline.durationSec, w.endSec + 0.28);
        stemGain.gain.setValueAtTime(w.gain, Math.max(fadeInEnd, w.endSec - 0.01));
        stemGain.gain.linearRampToValueAtTime(0, Math.max(w.endSec + 0.01, tailEnd));
        prevScheduledGain = 0;
      } else if (next) {
        const tailEnd = Math.min(next.startSec - 0.015, w.endSec + 0.45);
        stemGain.gain.setValueAtTime(w.gain, Math.max(fadeInEnd, w.endSec));
        stemGain.gain.linearRampToValueAtTime(0, Math.max(w.endSec + 0.02, tailEnd));
        prevScheduledGain = 0;
      } else {
        prevScheduledGain = w.gain;
      }
    }

    node.connect(stemGain);
    stemGain.connect(masterNode);
    const events = eventsMap.get(id) ?? [];
    ackPromises.push(sendScheduleAndWaitAck(node, events));
  }

  await Promise.all(ackPromises);

  options.onProgress?.('Rendering DSP audio offline', 0.5);
  const audioBuffer = await offlineCtx.startRendering();

  options.onProgress?.('Encoding 16-bit stereo WAV', 0.9);
  const left = audioBuffer.getChannelData(0);
  const right = audioBuffer.numberOfChannels > 1 ? audioBuffer.getChannelData(1) : left;
  const { wavBuffer, peakLinear, peakDb, rmsDb } = encodeWav16(left, right, sampleRate, {
    fadeOutSec: 1.25,
  });

  const blob = new Blob([wavBuffer], { type: 'audio/wav' });
  options.onProgress?.('Done', 1.0);

  return {
    wavBuffer,
    blob,
    audioBuffer,
    durationSec: audioBuffer.duration,
    sampleRate,
    peakLinear,
    peakDb,
    rmsDb,
  };
}

/** Quick single-instrument offline preview renderer for testing any instrument & preset. */
export async function renderInstrumentToWav(
  instrumentId: InstrumentId,
  presetId?: string,
  durationSec = 4.0,
  sampleRate = 48000
): Promise<OfflineRenderResult> {
  const spec = INSTRUMENTS[instrumentId];
  const preset = (presetId ? spec.presets.find((p) => p.id === presetId) : null) ?? spec.presets[0];
  const beatSec = 60 / 124;
  const durationBeats = durationSec / beatSec;

  const testNotes =
    instrumentId === 'foundry'
      ? buildFoundryTestNotes(durationBeats)
      : instrumentId === 'basalt'
        ? [
            { note: 38, velocity: 0.96, startBeat: 0.0, durationBeats: 0.45 },
            { note: 50, velocity: 0.94, startBeat: 0.5, durationBeats: 0.55 },
            { note: 45, velocity: 0.85, startBeat: 1.0, durationBeats: 0.45 },
            { note: 41, velocity: 0.92, startBeat: 1.5, durationBeats: 0.45 },
            { note: 38, velocity: 0.96, startBeat: 2.0, durationBeats: 0.9 },
            { note: 48, velocity: 0.94, startBeat: 3.0, durationBeats: 0.9 },
            { note: 50, velocity: 0.96, startBeat: 4.0, durationBeats: 1.5 },
          ]
        : [
            { note: 50, velocity: 0.88, startBeat: 0.0, durationBeats: 3.5 },
            { note: 57, velocity: 0.84, startBeat: 0.25, durationBeats: 3.25 },
            { note: 60, velocity: 0.86, startBeat: 0.5, durationBeats: 3.0 },
            { note: 64, velocity: 0.9, startBeat: 0.75, durationBeats: 2.75 },
            { note: 69, velocity: 0.92, startBeat: 2.0, durationBeats: 2.5 },
          ];

  const miniTimeline: DemoTimeline = {
    bpm: 124,
    beatSec,
    totalBeats: durationBeats,
    durationSec,
    finaleTracks: [],
    segments: [
      {
        id: `preview-${instrumentId}`,
        label: spec.name,
        view: 'endcard', // let tail ring cleanly
        instrumentId,
        presetId: preset.id,
        startBeat: 0,
        durationBeats,
        startSec: 0,
        endSec: durationSec,
        notes: testNotes,
        automations: [],
      },
    ],
  };

  return renderDemoToWav(miniTimeline, { sampleRate });
}

function buildFoundryTestNotes(durationBeats: number) {
  const notes = [];
  const totalSteps = Math.floor(durationBeats * 4);
  for (let s = 0; s < totalSteps; s++) {
    const t = s * 0.25;
    if (s % 4 === 0) notes.push({ note: 36, velocity: 1.0, startBeat: t, durationBeats: 0.2 });
    if (s % 8 === 4) {
      notes.push({ note: 38, velocity: 0.95, startBeat: t, durationBeats: 0.2 });
      notes.push({ note: 39, velocity: 0.72, startBeat: t, durationBeats: 0.2 });
    }
    notes.push({ note: s % 8 === 6 ? 46 : 42, velocity: s % 2 === 0 ? 0.8 : 0.45, startBeat: t, durationBeats: 0.15 });
  }
  return notes;
}

/** Trigger browser file download of a rendered WAV Blob. */
export function downloadWavBlob(blob: Blob, filename = 'nbt-vst-pack-demo.wav'): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
