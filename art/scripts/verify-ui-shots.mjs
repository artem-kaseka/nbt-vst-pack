#!/usr/bin/env node
// Captures 1920x1080 headless Chromium screenshots of Gallery, EndCard, and all 8 Instruments
// for visual alignment QA (owned by worker-ui).

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const OUT_DIR = path.join(ROOT, 'art/debug-shots');
fs.mkdirSync(OUT_DIR, { recursive: true });

process.env.PLAYWRIGHT_BROWSERS_PATH = path.join(ROOT, '.playwright-browsers');

const URL_BASE = 'http://127.0.0.1:5312';
const INSTRUMENTS = ['orbital', 'kiln', 'luthier', 'mica', 'foundry', 'rosin', 'chorale', 'basalt'];

async function waitForServer(url, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

const vite = spawn('npx', ['vite', '--port', '5312', '--host', '127.0.0.1', '--strictPort'], {
  cwd: ROOT,
  stdio: ['ignore', 'pipe', 'pipe'],
});

try {
  await waitForServer(URL_BASE);

  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  const errors = [];
  page.on('pageerror', (err) => errors.push(`PAGEERROR: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`CONSOLE_ERROR: ${msg.text()}`);
  });

  const views = [
    { name: 'gallery', url: `${URL_BASE}/?view=gallery` },
    { name: 'endcard', url: `${URL_BASE}/?view=endcard` },
    ...INSTRUMENTS.map((id) => ({ name: id, url: `${URL_BASE}/?instrument=${id}` })),
  ];

  for (const v of views) {
    await page.goto(v.url, { waitUntil: 'networkidle' });
    await page.waitForTimeout(300);

    // Trigger sample active notes/pads on instrument views so we inspect live glow & scope
    if (INSTRUMENTS.includes(v.name)) {
      await page.evaluate((id) => {
        const nbt = window.__nbt;
        if (!nbt) return;
        if (id === 'foundry') {
          nbt.ui.applyDemoFrame({
            timeSec: 1.25, durationSec: 50, bpm: 124, beat: 2, bar: 1, step16: 4,
            segmentIndex: 4, instrumentId: 'foundry', presetId: 'forge-electro', view: 'instrument',
            params: nbt.engine.getAllParams('foundry'),
            activeNotes: [36, 38], activePads: [0, 2, 4], pitchBend: 0, modWheel: 0, segmentProgress: 0.5,
          });
        } else {
          const base = (nbt.instruments[id].defaultOctave + 1) * 12;
          nbt.ui.applyDemoFrame({
            timeSec: 1.25, durationSec: 50, bpm: 124, beat: 2, bar: 1, step16: 6,
            segmentIndex: 0, instrumentId: id, presetId: nbt.engine.getActivePreset(id), view: 'instrument',
            params: nbt.engine.getAllParams(id),
            activeNotes: [base, base + 4, base + 7], activePads: [], pitchBend: 0, modWheel: 0, segmentProgress: 0.5,
          });
        }
      }, v.name);
      await page.waitForTimeout(100);
    }

    const brokenImgs = await page.evaluate(() => {
      return Array.from(document.querySelectorAll('img'))
        .filter((img) => !img.complete || img.naturalWidth === 0)
        .map((img) => img.src);
    });

    await page.screenshot({ path: path.join(OUT_DIR, `${v.name}.png`), type: 'png' });
    console.log(`Captured ${v.name}.png | brokenImgs=${brokenImgs.length}`);
    if (brokenImgs.length > 0) {
      errors.push(`BROKEN_IMGS(${v.name}): ${brokenImgs.join(', ')}`);
    }
  }

  await browser.close();

  if (errors.length > 0) {
    console.error('ERRORS DETECTED:\n' + errors.join('\n'));
    process.exitCode = 1;
  } else {
    console.log('ALL 10 VIEWS CAPTURED CLEANLY WITH ZERO ERRORS AND ZERO BROKEN IMAGES!');
  }
} finally {
  vite.kill('SIGTERM');
}
