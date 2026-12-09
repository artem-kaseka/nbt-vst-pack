// NBT VST PACK — AudioWorklet Module URLs & Processor Names
// Uses standard ESM `new URL(..., import.meta.url)` so Vite serves them directly in dev
// and bundles them cleanly as standalone assets in production, with zero bare imports inside worklets.

import type { InstrumentId } from '../../engine/types.ts';

export const PROCESSOR_NAMES: Record<InstrumentId, string> = {
  orbital: 'nbt-orbital',
  kiln: 'nbt-kiln',
  luthier: 'nbt-luthier',
  mica: 'nbt-mica',
  foundry: 'nbt-foundry',
  rosin: 'nbt-rosin',
  chorale: 'nbt-chorale',
  basalt: 'nbt-basalt',
};

export const MASTER_PROCESSOR_NAME = 'nbt-master';

export const WORKLET_URLS: Record<InstrumentId, string> = {
  orbital: new URL('./orbital.worklet.js', import.meta.url).href,
  kiln: new URL('./kiln.worklet.js', import.meta.url).href,
  luthier: new URL('./luthier.worklet.js', import.meta.url).href,
  mica: new URL('./mica.worklet.js', import.meta.url).href,
  foundry: new URL('./foundry.worklet.js', import.meta.url).href,
  rosin: new URL('./rosin.worklet.js', import.meta.url).href,
  chorale: new URL('./chorale.worklet.js', import.meta.url).href,
  basalt: new URL('./basalt.worklet.js', import.meta.url).href,
};

export const MASTER_WORKLET_URL = new URL('./master.worklet.js', import.meta.url).href;
