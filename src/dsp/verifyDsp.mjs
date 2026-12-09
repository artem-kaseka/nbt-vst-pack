// NBT VST PACK — Automated DSP & Loudness Verification Harness (Node.js)
// Evaluates the exact AudioWorkletProcessor JS files in a spec-compliant AudioWorkletGlobalScope shim
// at 48 kHz across all 8 instruments, all 32 presets, polyphony/sequencer tests, and the full demo timeline.

import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WORKLET_DIR = path.join(__dirname, 'worklets');
const SAMPLE_RATE = 48000;
const BLOCK_SIZE = 128;

function loadProcessorClass(filename) {
  const code = fs.readFileSync(path.join(WORKLET_DIR, filename), 'utf8');
  let registeredName = null;
  let RegisteredClass = null;

  class MockPort {
    constructor() {
      this.onmessage = null;
      this.sent = [];
    }
    postMessage(data) {
      this.sent.push(data);
    }
    deliver(data) {
      if (this.onmessage) this.onmessage({ data });
    }
  }

  class MockAudioWorkletProcessor {
    constructor() {
      this.port = new MockPort();
    }
  }

  const sandbox = {
    AudioWorkletProcessor: MockAudioWorkletProcessor,
    sampleRate: SAMPLE_RATE,
    currentFrame: 0,
    currentTime: 0,
    registerProcessor: (name, cls) => {
      registeredName = name;
      RegisteredClass = cls;
    },
    Math,
    Float32Array,
    Float64Array,
    Int16Array,
    Uint8Array,
    Array,
    Object,
    Number,
    console,
  };

  vm.runInNewContext(code, sandbox, { filename });
  if (!RegisteredClass) {
    throw new Error(`No processor registered in ${filename}`);
  }
  return { name: registeredName, ProcessorClass: RegisteredClass };
}

function renderProcessorBlocks(proc, numFrames, masterProc = null) {
  const numBlocks = Math.ceil(numFrames / BLOCK_SIZE);
  const outL = new Float32Array(numBlocks * BLOCK_SIZE);
  const outR = new Float32Array(numBlocks * BLOCK_SIZE);
  const blockL = new Float32Array(BLOCK_SIZE);
  const blockR = new Float32Array(BLOCK_SIZE);
  const mOutL = new Float32Array(BLOCK_SIZE);
  const mOutR = new Float32Array(BLOCK_SIZE);

  for (let b = 0; b < numBlocks; b++) {
    blockL.fill(0);
    blockR.fill(0);
    proc.process([], [[blockL, blockR]]);
    if (masterProc) {
      mOutL.fill(0);
      mOutR.fill(0);
      masterProc.process([[blockL, blockR]], [[mOutL, mOutR]]);
      outL.set(mOutL, b * BLOCK_SIZE);
      outR.set(mOutR, b * BLOCK_SIZE);
    } else {
      outL.set(blockL, b * BLOCK_SIZE);
      outR.set(blockR, b * BLOCK_SIZE);
    }
  }
  return { left: outL.subarray(0, numFrames), right: outR.subarray(0, numFrames) };
}

function analyzeStereo(left, right) {
  let nanCount = 0;
  let peak = 0;
  let sumSq = 0;
  let sumL = 0;
  let sumR = 0;
  let maxDelta = 0;
  let prevL = 0;

  for (let i = 0; i < left.length; i++) {
    const l = left[i];
    const r = right[i];
    if (!Number.isFinite(l) || !Number.isFinite(r)) {
      nanCount++;
      continue;
    }
    const al = Math.abs(l);
    const ar = Math.abs(r);
    if (al > peak) peak = al;
    if (ar > peak) peak = ar;
    sumSq += 0.5 * (l * l + r * r);
    sumL += l;
    sumR += r;
    const d = Math.abs(l - prevL);
    if (d > maxDelta) maxDelta = d;
    prevL = l;
  }

  const rms = Math.sqrt(sumSq / Math.max(1, left.length));
  const peakDb = peak > 1e-9 ? 20 * Math.log10(peak) : -120;
  const rmsDb = rms > 1e-9 ? 20 * Math.log10(rms) : -120;
  const dcOffset = Math.max(Math.abs(sumL / left.length), Math.abs(sumR / left.length));

  // Stereo width check (0 = pure mono, >0 = stereo)
  let diffSq = 0;
  for (let i = 0; i < left.length; i++) {
    const diff = left[i] - right[i];
    diffSq += diff * diff;
  }
  const stereoRatio = rms > 1e-6 ? Math.sqrt(diffSq / left.length) / rms : 0;

  return { nanCount, peak, peakDb, rmsDb, dcOffset, maxDelta, stereoRatio };
}

async function main() {
  // Dynamically import TS registry & timeline using Node 24 native TS execution
  const registry = await import('../engine/registry.ts');
  const demoMod = await import('../engine/demoTimeline.ts');
  const offlineMod = await import('../engine/offlineRenderer.ts');

  const masterLoaded = loadProcessorClass('master.worklet.js');
  const loaded = {};
  for (const id of registry.INSTRUMENT_IDS) {
    loaded[id] = loadProcessorClass(`${id}.worklet.js`);
  }

  let failures = 0;

  console.log('=== 1. PER-INSTRUMENT & ALL 32 PRESETS DSP AUDIT (48 kHz) ===');
  console.log(
    'Instrument'.padEnd(11) +
    'Preset'.padEnd(20) +
    'RMS dB'.padStart(9) +
    'Peak dB'.padStart(9) +
    'DC'.padStart(9) +
    'Stereo'.padStart(8) +
    'Status'.padStart(10)
  );
  console.log('-'.repeat(76));

  const instrumentAvgRms = {};

  for (const id of registry.INSTRUMENT_IDS) {
    const spec = registry.INSTRUMENTS[id];
    let rmsAccum = 0;

    for (const preset of spec.presets) {
      const proc = new loaded[id].ProcessorClass();
      const master = new masterLoaded.ProcessorClass();

      const merged = { ...registry.getDefaultParams(id), ...preset.params };
      const events = [{ frame: 0, type: 'gate', value: 1 }];
      for (const [k, v] of Object.entries(merged)) {
        events.push({ frame: 0, type: 'param', paramId: k, value: v });
      }

      if (id === 'foundry') {
        events.push({ frame: 0, type: 'param', paramId: 'playing', value: 1 });
      } else if (id === 'basalt') {
        events.push({ frame: 0, type: 'param', paramId: 'playing', value: 1 });
      } else {
        // Play a musical Dm9 chord + melody note over 2.5 seconds
        const notes = [50, 57, 60, 64, 69];
        notes.forEach((n, idx) => {
          const onF = Math.round(idx * 0.06 * SAMPLE_RATE);
          const offF = Math.round(1.35 * SAMPLE_RATE);
          events.push({ frame: onF, type: 'noteOn', note: n, velocity: 0.85 });
          events.push({ frame: offF, type: 'noteOff', note: n });
        });
      }

      proc.port.deliver({ type: 'schedule', events });
      const { left, right } = renderProcessorBlocks(proc, Math.round(1.8 * SAMPLE_RATE), master);
      const stats = analyzeStereo(left, right);
      rmsAccum += stats.rmsDb;

      const ok =
        stats.nanCount === 0 &&
        stats.rmsDb > -30 &&
        stats.rmsDb < -5 &&
        stats.peakDb <= -0.4 &&
        stats.dcOffset < 0.01;

      if (!ok) failures++;

      console.log(
        id.padEnd(11) +
        preset.id.padEnd(20) +
        stats.rmsDb.toFixed(1).padStart(9) +
        stats.peakDb.toFixed(1).padStart(9) +
        stats.dcOffset.toFixed(4).padStart(9) +
        stats.stereoRatio.toFixed(2).padStart(8) +
        (ok ? 'PASS' : 'WARN/FAIL').padStart(10)
      );
    }
    instrumentAvgRms[id] = rmsAccum / spec.presets.length;
  }

  console.log('\n=== 2. GAIN STAGING SUMMARY (Average RMS across 4 presets) ===');
  for (const id of registry.INSTRUMENT_IDS) {
    console.log(`  ${id.padEnd(10)}: ${instrumentAvgRms[id].toFixed(1)} dBFS`);
  }

  console.log('\n=== 3. POLYPHONY / VOICE STEALING & MONO LEGATO STRESS TEST ===');
  for (const id of registry.INSTRUMENT_IDS) {
    const proc = new loaded[id].ProcessorClass();
    const events = [{ frame: 0, type: 'gate', value: 1 }];
    // Trigger 12 rapid overlapping notes (forces voice stealing on 6/8-voice synths and legato stack on BASALT)
    for (let k = 0; k < 12; k++) {
      events.push({ frame: k * 600, type: 'noteOn', note: 48 + k * 2, velocity: 0.9 });
      events.push({ frame: k * 600 + 24000, type: 'noteOff', note: 48 + k * 2 });
    }
    proc.port.deliver({ type: 'schedule', events });
    const { left, right } = renderProcessorBlocks(proc, SAMPLE_RATE, null);
    const stats = analyzeStereo(left, right);
    const ok = stats.nanCount === 0 && stats.peak < 4.0 && stats.rmsDb > -36;
    if (!ok) failures++;
    console.log(`  ${id.padEnd(10)} stress: RMS=${stats.rmsDb.toFixed(1)} dB Peak=${stats.peakDb.toFixed(1)} dB NaNs=${stats.nanCount} -> ${ok ? 'PASS' : 'FAIL'}`);
  }

  console.log('\n=== 4. FULL 46.45s DEMO TIMELINE SIMULATION & SEGMENT LOUDNESS ===');
  const timeline = demoMod.DEFAULT_DEMO_TIMELINE;
  const totalFrames = Math.ceil(timeline.durationSec * SAMPLE_RATE);
  const schedules = offlineMod.buildScheduleFromTimeline(timeline, SAMPLE_RATE);

  const procs = {};
  for (const id of registry.INSTRUMENT_IDS) {
    procs[id] = new loaded[id].ProcessorClass();
    procs[id].port.deliver({ type: 'schedule', events: schedules.get(id) });
  }
  const master = new masterLoaded.ProcessorClass();
  master.port.deliver({ type: 'volume', value: 0.96 });

  const numBlocks = Math.ceil(totalFrames / BLOCK_SIZE);
  const fullL = new Float32Array(numBlocks * BLOCK_SIZE);
  const fullR = new Float32Array(numBlocks * BLOCK_SIZE);
  const mixL = new Float32Array(BLOCK_SIZE);
  const mixR = new Float32Array(BLOCK_SIZE);
  const tmpL = new Float32Array(BLOCK_SIZE);
  const tmpR = new Float32Array(BLOCK_SIZE);
  const outL = new Float32Array(BLOCK_SIZE);
  const outR = new Float32Array(BLOCK_SIZE);

  for (let b = 0; b < numBlocks; b++) {
    mixL.fill(0);
    mixR.fill(0);
    for (const id of registry.INSTRUMENT_IDS) {
      tmpL.fill(0);
      tmpR.fill(0);
      procs[id].process([], [[tmpL, tmpR]]);
      for (let i = 0; i < BLOCK_SIZE; i++) {
        mixL[i] += tmpL[i];
        mixR[i] += tmpR[i];
      }
    }
    outL.fill(0);
    outR.fill(0);
    master.process([[mixL, mixR]], [[outL, outR]]);
    fullL.set(outL, b * BLOCK_SIZE);
    fullR.set(outR, b * BLOCK_SIZE);
  }

  const fullStats = analyzeStereo(fullL.subarray(0, totalFrames), fullR.subarray(0, totalFrames));
  console.log(
    `Full Demo (${timeline.durationSec.toFixed(2)}s): RMS=${fullStats.rmsDb.toFixed(1)} dBFS, Peak=${fullStats.peakDb.toFixed(2)} dBFS, DC=${fullStats.dcOffset.toFixed(5)}, NaNs=${fullStats.nanCount}`
  );

  // Per showcase segment breakdown
  for (const seg of timeline.segments.slice(0, 8)) {
    const s0 = Math.round(seg.startSec * SAMPLE_RATE);
    const s1 = Math.min(totalFrames, Math.round(seg.endSec * SAMPLE_RATE));
    const st = analyzeStereo(fullL.subarray(s0, s1), fullR.subarray(s0, s1));
    const ok = st.nanCount === 0 && st.rmsDb > -24 && st.rmsDb < -7 && st.peakDb <= -0.4;
    if (!ok) failures++;
    console.log(
      `  ${seg.id.padEnd(14)} (${seg.instrumentId.padEnd(8)}) ` +
      `${seg.startSec.toFixed(2)}s-${seg.endSec.toFixed(2)}s  ` +
      `RMS=${st.rmsDb.toFixed(1).padStart(6)} dB  Peak=${st.peakDb.toFixed(1).padStart(6)} dB  ` +
      `Stereo=${st.stereoRatio.toFixed(2)} -> ${ok ? 'PASS' : 'WARN'}`
    );
  }

  // Test evaluateDemoAt determinism across timeline
  const evalSamples = [0, 1.5, 4.5, 8.2, 12.1, 16.0, 20.5, 25.0, 28.5, 32.0, 40.0, 44.0];
  for (const t of evalSamples) {
    const a = demoMod.evaluateDemoAt(timeline, t);
    const b = demoMod.evaluateDemoAt(timeline, t);
    if (JSON.stringify(a) !== JSON.stringify(b)) {
      failures++;
      console.error(`Non-deterministic evaluateDemoAt at t=${t}`);
    }
  }

  // Test WAV encoding header integrity
  const wavRes = offlineMod.encodeWav16(
    fullL.subarray(0, totalFrames),
    fullR.subarray(0, totalFrames),
    SAMPLE_RATE
  );
  const riff = Buffer.from(wavRes.wavBuffer, 0, 4).toString('ascii');
  const wave = Buffer.from(wavRes.wavBuffer, 8, 4).toString('ascii');
  if (riff !== 'RIFF' || wave !== 'WAVE' || wavRes.wavBuffer.byteLength !== 44 + totalFrames * 4) {
    failures++;
    console.error('WAV header validation FAILED');
  } else {
    console.log(`\nWAV Encoder check: PASS (${(wavRes.wavBuffer.byteLength / (1024 * 1024)).toFixed(2)} MB, 48kHz 16-bit Stereo PCM)`);
  }

  if (failures > 0) {
    console.error(`\nFAILED with ${failures} issue(s).`);
    process.exit(1);
  }
  console.log('\nALL DSP VERIFICATION CHECKS PASSED!');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
