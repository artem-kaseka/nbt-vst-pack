/// <reference types="vite/client" />
// NBT VST PACK — NB3 Art Asset Resolver
// Resolves every visual surface and sprite through art/manifest.json.
// Uses Vite import.meta.glob so assets work seamlessly in both `vite dev` AND `vite build`.

import manifestJson from '@art/manifest.json';
import type { InstrumentId } from '@engine/types';
import type { ArtManifest, ArtManifestEntry } from './types';

export const ART_MANIFEST = manifestJson as ArtManifest;

const bundledUrls = import.meta.glob<string>('/art/processed/**/*.{jpg,png}', {
  eager: true,
  query: '?url',
  import: 'default',
});

const assetById = new Map<string, ArtManifestEntry>();
for (const entry of ART_MANIFEST.assets) {
  assetById.set(entry.id, entry);
}

/**
 * Returns a Vite-servable URL for an asset id in art/manifest.json.
 */
export function getArtUrl(id: string): string {
  const entry = assetById.get(id);
  if (!entry) {
    throw new Error(`[NBT-UI] Unknown art asset id: "${id}"`);
  }
  const rel = entry.file.startsWith('/') ? entry.file : `/${entry.file}`;
  return bundledUrls[rel] ?? rel;
}

export function getArtEntry(id: string): ArtManifestEntry | undefined {
  return assetById.get(id);
}

export function isPlaceholderAsset(id: string): boolean {
  return assetById.get(id)?.placeholder ?? true;
}

export function hasAnyPlaceholderAssets(): boolean {
  return ART_MANIFEST.summary.placeholder > 0;
}

export function getFaceplateUrl(id: InstrumentId): string {
  return getArtUrl(`faceplate-${id}`);
}

export function getGalleryCardUrl(id: InstrumentId): string {
  return getArtUrl(`card-${id}`);
}

export function getKnobUrl(id: InstrumentId): string {
  return getArtUrl(`knob-${id}`);
}

export function getDialRingUrl(style: 'light' | 'dark'): string {
  return getArtUrl(style === 'dark' ? 'dial-ring-dark' : 'dial-ring-light');
}

export function getControlUrls() {
  return {
    sliderTrack: getArtUrl('slider-track'),
    sliderCap: getArtUrl('slider-cap'),
    switchOff: getArtUrl('switch-off'),
    switchOn: getArtUrl('switch-on'),
    padOff: getArtUrl('pad-off'),
    padOn: getArtUrl('pad-on'),
    padActive: getArtUrl('pad-active'),
    galleryBackdrop: getArtUrl('gallery-backdrop'),
    endCard: getArtUrl('end-card'),
  };
}

export function getKeySprites(style: 'classic' | 'dark') {
  return {
    white: getArtUrl(`key-${style}-white`),
    whiteDown: getArtUrl(`key-${style}-white-down`),
    black: getArtUrl(`key-${style}-black`),
    blackDown: getArtUrl(`key-${style}-black-down`),
  };
}

/**
 * Preload all NB3 images so instrument switches and demo cuts have zero frame-pop.
 */
export function preloadAllArt(): Promise<void> {
  const urls = ART_MANIFEST.assets
    .filter((a) => a.category !== 'live-data' && a.file)
    .map((a) => getArtUrl(a.id));

  return Promise.all(
    urls.map(
      (url) =>
        new Promise<void>((resolve) => {
          const img = new Image();
          img.onload = () => resolve();
          img.onerror = () => resolve();
          img.src = url;
        }),
    ),
  ).then(() => undefined);
}
