#!/usr/bin/env node
/**
 * NBT VST PACK — Deterministic Demo Video + Offline Audio Renderer
 *
 * Usage (always run under the render lock):
 *   flock /tmp/ai-inspo-50-render.lock node scripts/render-demo.mjs
 *
 * Outputs:
 *   - demo/demo-audio.wav   (offline-rendered real AudioWorklet audio)
 *   - demo/nbt-vst-pack.mp4 (1920x1080, 60 fps, H.264 High, yuv420p, CRF 20+, +faststart, AAC)
 *   - demo/stills/*.png     (verification stills extracted from final MP4)
 */

import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');
const DEMO_DIR = path.join(PROJECT_ROOT, 'demo');
const STILLS_DIR = path.join(DEMO_DIR, 'stills');
const WAV_PATH = path.join(DEMO_DIR, 'demo-audio.wav');
const MP4_PATH = path.join(DEMO_DIR, 'nbt-vst-pack.mp4');
const RAW_VIDEO_PATH = path.join(DEMO_DIR, 'video-only.mp4');

const HOST = '127.0.0.1';
const PORT = 5312;
const BASE_URL = `http://${HOST}:${PORT}`;
const FPS = 60;
const WIDTH = 1920;
const HEIGHT = 1080;
const MAX_BYTES = 40 * 1024 * 1024; // 40 MB limit

process.env.PLAYWRIGHT_BROWSERS_PATH = path.join(PROJECT_ROOT, '.playwright-browsers');

fs.mkdirSync(DEMO_DIR, { recursive: true });
fs.mkdirSync(STILLS_DIR, { recursive: true });

function checkServerReady() {
  return new Promise((resolve) => {
    const req = http.get(BASE_URL, (res) => {
      res.resume();
      resolve(res.statusCode && res.statusCode < 500);
    });
    req.on('error', () => resolve(false));
    req.setTimeout(1000, () => {
      req.destroy();
      resolve(false);
    });
  });
}

async function ensureDevServer() {
  if (await checkServerReady()) {
    console.log(`[render] Using existing Vite server at ${BASE_URL}`);
    return null;
  }
  console.log(`[render] Starting Vite dev server on ${BASE_URL}...`);
  const proc = spawn('npx', ['vite', '--host', HOST, '--port', String(PORT), '--strictPort'], {
    cwd: PROJECT_ROOT,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env },
  });
  proc.stdout.on('data', (d) => process.stdout.write(`[vite] ${d}`));
  proc.stderr.on('data', (d) => process.stderr.write(`[vite] ${d}`));

  for (let i = 0; i < 60; i++) {
    if (await checkServerReady()) {
      console.log('[render] Vite dev server ready.');
      return proc;
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  proc.kill('SIGTERM');
  throw new Error('Vite dev server failed to start on port 5312');
}

function runFfmpeg(args) {
  return new Promise((resolve, reject) => {
    const proc = spawn('ffmpeg', args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let stderr = '';
    proc.stderr.on('data', (d) => {
      stderr += d.toString();
    });
    proc.on('close', (code) => {
      if (code === 0) resolve(stderr);
      else reject(new Error(`ffmpeg exited with code ${code}:\n${stderr.slice(-2000)}`));
    });
  });
}

async function main() {
  const viteProc = await ensureDevServer();
  let browser;

  try {
    browser = await chromium.launch({
      headless: true,
      args: [
        '--autoplay-policy=no-user-gesture-required',
        '--use-gl=angle',
        '--use-angle=swiftshader',
        '--enable-unsafe-swiftshader',
        '--disable-gpu-sandbox',
      ],
    });

    // -------------------------------------------------------------------------
    // STEP 1: Open 1920x1080 demo page & render offline DSP audio via OfflineAudioContext
    // Keeping the same page caches the rendered stereo PCM inside window.__demo
    // so every video frame's oscilloscope/spectrum/VU meter reflects the REAL audio!
    // -------------------------------------------------------------------------
    console.log('[render] Step 1/4: Loading /?demo=1 and rendering offline DSP audio...');
    const page = await browser.newPage({
      viewport: { width: WIDTH, height: HEIGHT },
      deviceScaleFactor: 1,
    });
    page.on('console', (msg) => {
      if (msg.type() === 'error') console.error('[demo-page console.error]', msg.text());
    });
    page.on('pageerror', (err) => console.error('[demo-page error]', err));

    await page.goto(`${BASE_URL}/?demo=1&render=audio&autodownload=0`, {
      waitUntil: 'networkidle',
    });
    await page.waitForFunction(() => Boolean(window.__demo && window.__demo.ready), {
      timeout: 30000,
    });

    const audioResult = await page.evaluate(async () => {
      const res = await window.__demo.renderOfflineAudio({ sampleRate: 48000, download: false });
      const bytes = new Uint8Array(res.wavBuffer);
      const chunkSize = 0x8000;
      let binary = '';
      for (let i = 0; i < bytes.length; i += chunkSize) {
        binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
      }
      return {
        base64: btoa(binary),
        durationSec: res.durationSec,
        sampleRate: res.sampleRate,
        peakDb: res.peakDb,
        rmsDb: res.rmsDb,
        hasTelemetry: window.__demo.hasAudioTelemetry(),
        timelineDuration: window.__demo.duration,
      };
    });

    const wavBuf = Buffer.from(audioResult.base64, 'base64');
    fs.writeFileSync(WAV_PATH, wavBuf);
    console.log(
      `[render] Saved ${WAV_PATH} (${(wavBuf.length / (1024 * 1024)).toFixed(2)} MB) | ` +
        `duration=${audioResult.durationSec.toFixed(2)}s sr=${audioResult.sampleRate}Hz ` +
        `peak=${audioResult.peakDb.toFixed(2)} dBFS rms=${audioResult.rmsDb.toFixed(2)} dBFS ` +
        `telemetry=${audioResult.hasTelemetry}`
    );

    // Verify audio loudness with ffmpeg volumedetect
    const volOut = await runFfmpeg(['-i', WAV_PATH, '-af', 'volumedetect', '-f', 'null', '-']);
    for (const line of volOut.split('\n')) {
      if (line.includes('mean_volume') || line.includes('max_volume')) {
        console.log(`[audio-check] ${line.trim()}`);
      }
    }

    // -------------------------------------------------------------------------
    // STEP 2: Frame-by-frame deterministic 1920x1080 @ 60 fps capture
    // -------------------------------------------------------------------------
    console.log('[render] Step 2/4: Capturing deterministic 1920x1080 @ 60 fps frames...');

    // Wait for all images & fonts to decode
    await page.evaluate(async () => {
      const imgs = Array.from(document.querySelectorAll('img'));
      await Promise.all(
        imgs.map((img) =>
          img.complete ? img.decode().catch(() => {}) : new Promise((r) => { img.onload = r; img.onerror = r; })
        )
      );
      if (document.fonts && document.fonts.ready) {
        await document.fonts.ready;
      }
    });

    const durationSec = audioResult.timelineDuration;
    const totalFrames = Math.round(durationSec * FPS);
    console.log(`[render] Timeline duration: ${durationSec.toFixed(3)}s -> ${totalFrames} frames @ ${FPS} fps`);

    // Pipe high-quality JPEG (q=96) frames into ffmpeg (6x faster than PNG zlib, visually identical after H.264 yuv420p CRF 20)
    const encodePass = async (crf) => {
      const ffmpegProc = spawn(
        'ffmpeg',
        [
          '-y',
          '-f', 'image2pipe',
          '-vcodec', 'mjpeg',
          '-framerate', String(FPS),
          '-i', '-',
          '-i', WAV_PATH,
          '-map', '0:v:0',
          '-map', '1:a:0',
          '-vf', 'scale=1920:1080:in_range=full:out_range=tv,format=yuv420p',
          '-c:v', 'libx264',
          '-profile:v', 'high',
          '-level:v', '4.2',
          '-pix_fmt', 'yuv420p',
          '-color_range', 'tv',
          '-colorspace', 'bt709',
          '-color_primaries', 'bt709',
          '-color_trc', 'bt709',
          '-crf', String(crf),
          '-preset', 'medium',
          '-r', String(FPS),
          '-c:a', 'aac',
          '-b:a', '256k',
          '-ar', '48000',
          '-movflags', '+faststart',
          '-shortest',
          MP4_PATH,
        ],
        { stdio: ['pipe', 'pipe', 'pipe'] }
      );

      let ffStderr = '';
      ffmpegProc.stderr.on('data', (d) => {
        ffStderr += d.toString();
      });

      const ffDone = new Promise((resolve, reject) => {
        ffmpegProc.on('close', (code) => {
          if (code === 0) resolve();
          else reject(new Error(`ffmpeg mux exited ${code}:\n${ffStderr.slice(-2000)}`));
        });
      });

      const cdp = await page.context().newCDPSession(page);
      const tStart = Date.now();
      for (let frame = 0; frame < totalFrames; frame++) {
        const t = frame / FPS;
        await page.evaluate((timeSec) => {
          window.__demo.seek(timeSec);
          return new Promise((r) => requestAnimationFrame(r));
        }, t);

        const { data } = await cdp.send('Page.captureScreenshot', {
          format: 'jpeg',
          quality: 96,
          fromSurface: true,
        });
        const jpg = Buffer.from(data, 'base64');
        if (!ffmpegProc.stdin.write(jpg)) {
          await new Promise((r) => ffmpegProc.stdin.once('drain', r));
        }

        if (frame % 180 === 0 || frame === totalFrames - 1) {
          const elapsed = ((Date.now() - tStart) / 1000).toFixed(1);
          const pct = (((frame + 1) / totalFrames) * 100).toFixed(1);
          console.log(`[render] Frame ${frame + 1}/${totalFrames} (${pct}%) | t=${t.toFixed(2)}s | elapsed=${elapsed}s`);
        }
      }

      ffmpegProc.stdin.end();
      await ffDone;
    };

    await encodePass(20);
    await page.close();

    // -------------------------------------------------------------------------
    // STEP 3: Enforce < 40 MB size budget (re-encode at higher CRF if needed)
    // -------------------------------------------------------------------------
    let sizeBytes = fs.statSync(MP4_PATH).size;
    let currentCrf = 20;
    while (sizeBytes >= MAX_BYTES && currentCrf < 30) {
      currentCrf += 2;
      console.log(
        `[render] File size ${(sizeBytes / (1024 * 1024)).toFixed(2)} MB >= 40 MB; re-encoding at CRF ${currentCrf}...`
      );
      fs.renameSync(MP4_PATH, RAW_VIDEO_PATH);
      await runFfmpeg([
        '-y',
        '-i', RAW_VIDEO_PATH,
        '-c:v', 'libx264',
        '-profile:v', 'high',
        '-level:v', '4.2',
        '-pix_fmt', 'yuv420p',
        '-crf', String(currentCrf),
        '-preset', 'medium',
        '-c:a', 'copy',
        '-movflags', '+faststart',
        MP4_PATH,
      ]);
      fs.unlinkSync(RAW_VIDEO_PATH);
      sizeBytes = fs.statSync(MP4_PATH).size;
    }

    // -------------------------------------------------------------------------
    // STEP 4: Verify with ffprobe + extract inspection stills
    // -------------------------------------------------------------------------
    console.log('[render] Step 4/4: Running ffprobe verification and extracting stills...');
    const probeJson = execFileSync(
      'ffprobe',
      ['-v', 'quiet', '-print_format', 'json', '-show_format', '-show_streams', MP4_PATH],
      { encoding: 'utf8' }
    );
    const probe = JSON.parse(probeJson);
    const vStream = probe.streams.find((s) => s.codec_type === 'video');
    const aStream = probe.streams.find((s) => s.codec_type === 'audio');

    console.log('=== FFPROBE SUMMARY ===');
    console.log(`File:       ${MP4_PATH}`);
    console.log(`Size:       ${sizeBytes} bytes (${(sizeBytes / (1024 * 1024)).toFixed(2)} MB)`);
    console.log(`Duration:   ${Number(probe.format.duration).toFixed(3)} s`);
    console.log(`Video:      ${vStream.codec_name} (${vStream.profile}) ${vStream.width}x${vStream.height} ${vStream.pix_fmt} @ ${vStream.r_frame_rate} fps`);
    console.log(`Audio:      ${aStream.codec_name} ${aStream.sample_rate} Hz ${aStream.channels}ch ${Math.round(Number(aStream.bit_rate || 0) / 1000)} kbps`);
    console.log('=======================');

    // Extract 12 verification stills across the final encoded MP4
    for (const old of fs.readdirSync(STILLS_DIR)) {
      fs.unlinkSync(path.join(STILLS_DIR, old));
    }
    const dur = Number(probe.format.duration);
    const sampleTimes = [
      2.2, 5.65, 8.0, 15.5, 20.8, 24.0, 30.0, 35.5, 40.3, 44.0, 52.0, 57.7, 61.5, 67.5, 76.0, Math.max(0.5, dur - 2.4),
    ].filter((t) => t < dur - 0.1);

    for (let idx = 0; idx < sampleTimes.length; idx++) {
      const t = sampleTimes[idx];
      const outStill = path.join(STILLS_DIR, `still-${String(idx + 1).padStart(2, '0')}-${t.toFixed(1)}s.png`);
      await runFfmpeg(['-y', '-ss', t.toFixed(3), '-i', MP4_PATH, '-frames:v', '1', outStill]);
    }
    console.log(`[render] Extracted ${sampleTimes.length} verification stills into ${STILLS_DIR}`);
  } finally {
    if (browser) await browser.close();
    if (viteProc) {
      try {
        viteProc.kill('SIGKILL');
      } catch {}
    }
  }
  process.exit(0);
}

main().catch((err) => {
  console.error('[render] FATAL:', err);
  process.exit(1);
});
