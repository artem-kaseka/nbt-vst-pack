#!/usr/bin/env node
// NBT VST PACK — Asset Builder & NB3 Manifest Generator
// Processes NB3 raw images in art/raw/ -> art/processed/ (chroma-key, spill suppress, trim/center, thumbnails)
// Generates unmistakably-flagged blueprint placeholders when NB3 raw art is awaiting quota reset.
// Always emits art/manifest.json with accurate counts by source (NB3 | code | placeholder).

import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { INSTRUMENTS, RAW_NB3_SOURCES, CODE_VISUALS } from './asset-catalog.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const MANIFEST_PATH = path.join(ROOT, 'art/manifest.json');

function ensureDir(filePath) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
}

function escXml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function findRawFile(rawRelPath) {
  const full = path.join(ROOT, rawRelPath);
  if (fs.existsSync(full)) return full;
  const pngAlt = full.replace(/\.jpg$/i, '.png');
  if (fs.existsSync(pngAlt)) return pngAlt;
  const webpAlt = full.replace(/\.jpg$/i, '.webp');
  if (fs.existsSync(webpAlt)) return webpAlt;
  return null;
}

/**
 * Chroma-key an RGBA raw buffer against [kr, kg, kb] with smooth alpha feathering + color spill suppression.
 */
function chromaKeyBuffer(data, width, height, { color, threshold = 90, feather = 32 }) {
  const [kr, kg, kb] = color;
  const isMagenta = kr > 200 && kg < 80 && kb > 200;
  const isGreen = kr < 80 && kg > 200 && kb < 80;

  for (let i = 0; i < data.length; i += 4) {
    let r = data[i];
    let g = data[i + 1];
    let b = data[i + 2];

    let keyScore;
    if (isMagenta) {
      // Magenta dominance: both R and B significantly above G
      const rbMin = Math.min(r, b);
      const rbDiff = Math.abs(r - b);
      const dist = Math.hypot(r - kr, g - kg, b - kb);
      const chromaDom = rbMin - g - rbDiff * 0.45;
      keyScore = Math.min(dist, Math.max(0, 175 - chromaDom * 1.45));
    } else if (isGreen) {
      const rbMax = Math.max(r, b);
      const dist = Math.hypot(r - kr, g - kg, b - kb);
      const chromaDom = g - rbMax;
      keyScore = Math.min(dist, Math.max(0, 175 - chromaDom * 1.45));
    } else {
      keyScore = Math.hypot(r - kr, g - kg, b - kb);
    }

    if (keyScore <= threshold) {
      data[i + 3] = 0;
    } else if (keyScore < threshold + feather) {
      const alpha = Math.round(((keyScore - threshold) / feather) * 255);
      data[i + 3] = alpha;
    }

    // Spill suppression on semi-transparent edge pixels (and slight interior spill)
    if (data[i + 3] > 0) {
      if (isMagenta) {
        const rbMin = Math.min(r, b);
        if (rbMin > g + 22 && Math.abs(r - b) < 55) {
          const spill = (rbMin - g) * 0.6;
          data[i] = Math.max(0, Math.round(r - spill));
          data[i + 2] = Math.max(0, Math.round(b - spill));
        }
      } else if (isGreen) {
        const rbMax = Math.max(r, b);
        if (g > rbMax + 20) {
          data[i + 1] = Math.round(rbMax + (g - rbMax) * 0.35);
        }
      }
    }
  }
}

/**
 * Find tight bounding box of opaque pixels (alpha > 24).
 */
function findAlphaBBox(data, width, height) {
  let minX = width, minY = height, maxX = -1, maxY = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] > 24) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX || maxY < minY) return null;
  return { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
}

async function processChromaOutput(rawPath, outSpec, chromaKey) {
  const outPath = path.join(ROOT, outSpec.file);
  ensureDir(outPath);

  const img = sharp(rawPath).ensureAlpha();
  const meta = await img.metadata();
  let region = img;

  if ((outSpec.mode === 'chroma-crop' || outSpec.mode === 'chroma-crop-fixed') && outSpec.crop) {
    const [cx, cy, cw, ch] = outSpec.crop;
    const left = Math.max(0, Math.floor(cx * meta.width));
    const top = Math.max(0, Math.floor(cy * meta.height));
    const width = Math.min(meta.width - left, Math.max(1, Math.floor(cw * meta.width)));
    const height = Math.min(meta.height - top, Math.max(1, Math.floor(ch * meta.height)));
    region = sharp(rawPath).extract({ left, top, width, height }).ensureAlpha();
  }

  const { data, info } = await region.raw().toBuffer({ resolveWithObject: true });
  chromaKeyBuffer(data, info.width, info.height, chromaKey);

  let pipeline = sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } });

  if (outSpec.mode !== 'chroma-crop-fixed') {
    const bbox = findAlphaBBox(data, info.width, info.height);
    if (bbox) {
      const pad = outSpec.pad !== undefined ? outSpec.pad : Math.max(2, Math.round(Math.max(bbox.w, bbox.h) * 0.02));
      const left = Math.max(0, bbox.x - pad);
      const top = Math.max(0, bbox.y - pad);
      const w = Math.min(info.width - left, bbox.w + pad * 2);
      const h = Math.min(info.height - top, bbox.h + pad * 2);
      pipeline = pipeline.extract({ left, top, width: w, height: h });
    }
  }

  await pipeline
    .resize(outSpec.width, outSpec.height, {
      fit: outSpec.fit ?? 'contain',
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .png({ compressionLevel: 9 })
    .toFile(outPath);
}

async function processCoverJpg(rawPath, outSpec) {
  const outPath = path.join(ROOT, outSpec.file);
  ensureDir(outPath);
  await sharp(rawPath)
    .resize(outSpec.width, outSpec.height, { fit: 'cover', position: 'centre' })
    .jpeg({ quality: 92, mozjpeg: true })
    .toFile(outPath);
}

/**
 * Generates an unmistakably-flagged wireframe blueprint placeholder (NEVER pretending to be NB3 art).
 */
async function generatePlaceholder(sourceSpec, outSpec) {
  const outPath = path.join(ROOT, outSpec.file);
  ensureDir(outPath);

  const w = outSpec.width;
  const h = outSpec.height;
  const inst = INSTRUMENTS.find((i) => i.id === sourceSpec.instrument);
  const accent = inst?.accent ?? '#f59e0b';
  const bg = inst?.bgHint ?? '#17191f';

  let svg = '';
  if (sourceSpec.category === 'faceplate') {
    const sections = inst?.sections ?? ['SEC 1', 'SEC 2', 'SEC 3', 'SEC 4'];
    const secW = (w * 0.94 - (sections.length - 1) * 18) / sections.length;
    const secXml = sections
      .map((title, idx) => {
        const sx = Math.round(w * 0.03 + idx * (secW + 18));
        const sy = Math.round(h * 0.25);
        const sh = Math.round(h * 0.48);
        return `
          <rect x="${sx}" y="${sy}" width="${Math.round(secW)}" height="${sh}" rx="8" fill="rgba(0,0,0,0.22)" stroke="${accent}" stroke-opacity="0.45" stroke-width="2" stroke-dasharray="8 6"/>
          <text x="${sx + 16}" y="${sy + 28}" fill="${accent}" font-family="monospace" font-size="${Math.round(h * 0.02)}" font-weight="700" letter-spacing="3">${escXml(title)}</text>
        `;
      })
      .join('');

    svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
      <defs>
        <pattern id="diag" width="28" height="28" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="28" stroke="#ffffff" stroke-opacity="0.06" stroke-width="4"/>
        </pattern>
      </defs>
      <rect width="${w}" height="${h}" fill="${bg}"/>
      <rect width="${w}" height="${h}" fill="url(#diag)"/>
      <rect x="8" y="8" width="${w - 16}" height="${h - 16}" rx="12" fill="none" stroke="${accent}" stroke-opacity="0.55" stroke-width="3"/>
      <text x="${Math.round(w * 0.035)}" y="${Math.round(h * 0.115)}" fill="#f8fafc" font-family="monospace" font-size="${Math.round(h * 0.052)}" font-weight="800" letter-spacing="8">${escXml(inst?.name ?? sourceSpec.id)}</text>
      <text x="${Math.round(w * 0.035)}" y="${Math.round(h * 0.155)}" fill="${accent}" font-family="monospace" font-size="${Math.round(h * 0.017)}" letter-spacing="3">${escXml(`${inst?.subtitle ?? ''} // ${inst?.material ?? ''}`)}</text>
      <rect x="${Math.round(w * 0.38)}" y="${Math.round(h * 0.04)}" width="${Math.round(w * 0.58)}" height="${Math.round(h * 0.175)}" rx="8" fill="#06080b" stroke="${accent}" stroke-opacity="0.6" stroke-width="2"/>
      ${secXml}
      <rect x="${Math.round(w * 0.03)}" y="${Math.round(h * 0.76)}" width="${Math.round(w * 0.94)}" height="${Math.round(h * 0.21)}" rx="8" fill="#090b0f" stroke="${accent}" stroke-opacity="0.45" stroke-width="2" stroke-dasharray="8 6"/>
      <rect x="${Math.round(w * 0.38)}" y="${Math.round(h * 0.935)}" width="${Math.round(w * 0.24)}" height="${Math.round(h * 0.034)}" rx="4" fill="#7f1d1d" stroke="#f87171" stroke-width="1.5"/>
      <text x="${Math.round(w * 0.5)}" y="${Math.round(h * 0.958)}" text-anchor="middle" fill="#fecaca" font-family="monospace" font-size="${Math.round(h * 0.016)}" font-weight="700">NB3 PLACEHOLDER — ${outSpec.id}</text>
    </svg>`;
  } else if (sourceSpec.category === 'knob') {
    svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
      <circle cx="${w / 2}" cy="${h / 2}" r="${w * 0.42}" fill="${bg}" stroke="${accent}" stroke-width="6" stroke-dasharray="10 6"/>
      <circle cx="${w / 2}" cy="${h / 2}" r="${w * 0.31}" fill="#14171d" stroke="#cbd5e1" stroke-opacity="0.4" stroke-width="3"/>
      <line x1="${w / 2}" y1="${h * 0.12}" x2="${w / 2}" y2="${h * 0.46}" stroke="${accent}" stroke-width="10" stroke-linecap="round"/>
      <text x="${w / 2}" y="${h * 0.68}" text-anchor="middle" fill="#fecaca" font-family="monospace" font-size="18" font-weight="700">NB3</text>
    </svg>`;
  } else if (sourceSpec.category === 'dial') {
    const stroke = sourceSpec.id.includes('dark') ? '#262a30' : '#d8dee9';
    const ticks = [];
    for (let i = 0; i <= 20; i++) {
      const deg = -135 + (i / 20) * 270;
      const rad = ((deg - 90) * Math.PI) / 180;
      const r1 = w * (i % 5 === 0 ? 0.40 : 0.43);
      const r2 = w * 0.48;
      ticks.push(`<line x1="${(w / 2 + Math.cos(rad) * r1).toFixed(1)}" y1="${(h / 2 + Math.sin(rad) * r1).toFixed(1)}" x2="${(w / 2 + Math.cos(rad) * r2).toFixed(1)}" y2="${(h / 2 + Math.sin(rad) * r2).toFixed(1)}" stroke="${stroke}" stroke-width="${i % 5 === 0 ? 3.5 : 2}" stroke-linecap="round"/>`);
    }
    svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${ticks.join('')}</svg>`;
  } else if (outSpec.id === 'slider-track') {
    svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
      <rect x="${w * 0.42}" y="${h * 0.06}" width="${w * 0.16}" height="${h * 0.88}" rx="4" fill="#0b0d11" stroke="#94a3b8" stroke-width="2"/>
    </svg>`;
  } else if (outSpec.id === 'slider-cap') {
    svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
      <rect x="6" y="6" width="${w - 12}" height="${h - 12}" rx="6" fill="#272c35" stroke="#e2e8f0" stroke-width="3" stroke-dasharray="6 4"/>
      <line x1="16" y1="${h / 2}" x2="${w - 16}" y2="${h / 2}" stroke="#38bdf8" stroke-width="4"/>
    </svg>`;
  } else if (sourceSpec.category === 'switch') {
    const isOn = outSpec.id.endsWith('-on');
    svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
      <circle cx="${w / 2}" cy="${h / 2}" r="${w * 0.34}" fill="#1f242c" stroke="${isOn ? '#f59e0b' : '#64748b'}" stroke-width="4"/>
      <rect x="${w * 0.40}" y="${isOn ? h * 0.16 : h * 0.48}" width="${w * 0.20}" height="${h * 0.36}" rx="6" fill="${isOn ? '#fbbf24' : '#94a3b8'}"/>
    </svg>`;
  } else if (sourceSpec.category === 'pad') {
    const isActive = outSpec.id.endsWith('-active');
    const isOn = outSpec.id.endsWith('-on');
    const fill = isActive ? '#ff8533' : isOn ? '#3f2a1d' : '#1b1e24';
    const led = isActive ? '#fff7ed' : isOn ? '#ff6b1a' : '#334155';
    svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
      <rect x="6" y="6" width="${w - 12}" height="${h - 12}" rx="10" fill="${fill}" stroke="${led}" stroke-width="4"/>
      <rect x="${w * 0.2}" y="${h * 0.14}" width="${w * 0.6}" height="${h * 0.1}" rx="4" fill="${led}"/>
    </svg>`;
  } else if (sourceSpec.category === 'keyboard') {
    const isBlack = outSpec.id.includes('black');
    const isDown = outSpec.id.includes('down');
    const isDarkTheme = outSpec.id.includes('dark');
    const fill = isBlack
      ? isDown ? '#1e3a5f' : '#15181e'
      : isDarkTheme
        ? isDown ? '#38bdf8' : '#cbd5e1'
        : isDown ? '#f5d08a' : '#efe9dc';
    const stroke = isDown ? (isDarkTheme ? '#7dd3fc' : '#f59e0b') : '#475569';
    svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
      <rect x="2" y="2" width="${w - 4}" height="${h - 4}" rx="6" fill="${fill}" stroke="${stroke}" stroke-width="3"/>
    </svg>`;
  } else {
    // gallery-backdrop or end-card
    const label = sourceSpec.id === 'end-card' ? 'NBT VST PACK — END CARD' : 'NBT VST PACK — STUDIO RACK GALLERY';
    svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
      <defs>
        <pattern id="gdiag" width="32" height="32" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="32" stroke="#ffffff" stroke-opacity="0.05" stroke-width="4"/>
        </pattern>
      </defs>
      <rect width="${w}" height="${h}" fill="#0f1116"/>
      <rect width="${w}" height="${h}" fill="url(#gdiag)"/>
      <rect x="16" y="16" width="${w - 32}" height="${h - 32}" rx="16" fill="none" stroke="#f59e0b" stroke-opacity="0.45" stroke-width="3" stroke-dasharray="12 8"/>
      <text x="${w / 2}" y="${sourceSpec.id === 'end-card' ? h * 0.46 : h * 0.1}" text-anchor="middle" fill="#f8fafc" font-family="monospace" font-size="${sourceSpec.id === 'end-card' ? 84 : 44}" font-weight="800" letter-spacing="10">NBT VST PACK</text>
      <text x="${w / 2}" y="${sourceSpec.id === 'end-card' ? h * 0.54 : h * 0.145}" text-anchor="middle" fill="#f59e0b" font-family="monospace" font-size="22" letter-spacing="4">${label} (NB3 PLACEHOLDER — AWAITING QUOTA RESET)</text>
    </svg>`;
  }

  const pipeline = sharp(Buffer.from(svg));
  if (outPath.endsWith('.jpg')) {
    await pipeline.jpeg({ quality: 88 }).toFile(outPath);
  } else {
    await pipeline.png().toFile(outPath);
  }
}

async function main() {
  const assets = [];
  let nb3Count = 0;
  let placeholderCount = 0;

  for (const spec of RAW_NB3_SOURCES) {
    const rawFound = findRawFile(spec.rawFile);
    const isNB3 = Boolean(rawFound);

    for (const outSpec of spec.outputs) {
      if (isNB3) {
        if (outSpec.mode === 'cover-jpg') {
          await processCoverJpg(rawFound, outSpec);
        } else {
          await processChromaOutput(rawFound, outSpec, spec.chromaKey);
        }
        nb3Count++;
      } else {
        await generatePlaceholder(spec, outSpec);
        placeholderCount++;
      }

      assets.push({
        id: outSpec.id,
        category: outSpec.id.startsWith('card-') ? 'gallery-card' : spec.category,
        instrument: spec.instrument,
        file: outSpec.file,
        rawFile: spec.rawFile,
        width: outSpec.width,
        height: outSpec.height,
        source: isNB3 ? 'NB3' : 'placeholder',
        placeholder: !isNB3,
        chromaKey: spec.chromaKey ? spec.chromaKey.color : null,
        prompt: spec.prompt,
      });
    }
  }

  for (const codeVis of CODE_VISUALS) {
    assets.push(codeVis);
  }

  const manifest = {
    version: 1,
    generatedAt: new Date().toISOString(),
    quotaStatus: placeholderCount === 0 ? 'complete_all_nb3' : 'waiting_nb3_quota_reset',
    summary: {
      total: assets.length,
      NB3: nb3Count,
      code: CODE_VISUALS.length,
      placeholder: placeholderCount,
    },
    assets,
  };

  ensureDir(MANIFEST_PATH);
  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2) + '\n');

  console.log(
    `Built ${assets.length} visuals -> NB3: ${nb3Count}, code: ${CODE_VISUALS.length}, placeholder: ${placeholderCount}`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
