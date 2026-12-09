// NBT VST PACK — Public UI Module Entrypoint (owned by worker-ui)

import './ui.css';

export { NbtAppShell, mountNbtUi } from './AppShell';
export type { KeyboardInputLike, MountUiOptions } from './AppShell';
export {
  ART_MANIFEST,
  getArtEntry,
  getArtUrl,
  getControlUrls,
  getDialRingUrl,
  getFaceplateUrl,
  getGalleryCardUrl,
  getKeySprites,
  getKnobUrl,
  hasAnyPlaceholderAssets,
  isPlaceholderAsset,
  preloadAllArt,
} from './art';
export { INSTRUMENT_LAYOUTS } from './layouts';
export type { ControlPlacement, ControlWidgetKind, InstrumentLayout, RectPct } from './layouts';
export { createStubEngine } from './stubEngine';
export type { ArtManifest, ArtManifestEntry, DemoFrameStateLike, EngineAdapter, UIViewMode } from './types';
