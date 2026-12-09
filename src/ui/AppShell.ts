// NBT VST PACK — Top-Level UI Shell & Deterministic Demo View Controller
// Manages the aspect-locked 16:9 (1920x1080) hardware stage, Gallery/Instrument/EndCard views,
// live 60 fps display & meter loop, computer-keyboard input, and deterministic seek rendering.

import { INSTRUMENT_LIST, INSTRUMENTS } from '@engine/registry';
import type { InstrumentId, MeterData } from '@engine/types';
import { ART_MANIFEST, hasAnyPlaceholderAssets, preloadAllArt } from './art';
import { EndCardView } from './components/EndCardView';
import { GalleryView } from './components/GalleryView';
import { InstrumentView } from './components/InstrumentView';
import type { DemoFrameStateLike, EngineAdapter, UIViewMode } from './types';

export interface KeyboardInputLike {
  getOctave(): number;
  setOctave(oct: number): void;
  onStateChange(cb: (state: { octave: number; velocity: number }) => void): () => void;
}

export interface MountUiOptions {
  initialView?: UIViewMode;
  initialInstrument?: InstrumentId;
  demoMode?: boolean;
  /** Optional KeyboardInput from @engine/keyboard for bidirectional Z/X octave sync */
  keyboardInput?: KeyboardInputLike;
  /** Attach built-in QWERTY piano handler when external KeyboardInput isn't attached. Default: false */
  enableBuiltinPianoKeys?: boolean;
  onUserGesture?: () => void;
}

const EMPTY_METER: MeterData = {
  peakL: 0,
  peakR: 0,
  rmsL: 0,
  rmsR: 0,
  activeVoices: 0,
  currentStep: -1,
  waveform: new Float32Array(256),
  spectrum: new Float32Array(128),
};

const QWERTY_SEMITONES: Record<string, number> = {
  KeyA: 0, KeyW: 1, KeyS: 2, KeyE: 3, KeyD: 4, KeyF: 5,
  KeyT: 6, KeyG: 7, KeyY: 8, KeyH: 9, KeyU: 10, KeyJ: 11,
  KeyK: 12, KeyO: 13, KeyL: 14, KeyP: 15, Semicolon: 16,
};

export class NbtAppShell {
  private readonly container: HTMLElement;
  private readonly engine: EngineAdapter;
  private readonly rootEl: HTMLDivElement;
  private readonly stageEl: HTMLDivElement;
  private readonly viewSlotEl: HTMLDivElement;
  private readonly cinemaVignetteEl: HTMLDivElement;
  private readonly cinemaRimEl: HTMLDivElement;
  private readonly cinemaFlashEl: HTMLDivElement;
  private readonly cinemaFadeEl: HTMLDivElement;
  private readonly cinemaBannerEl: HTMLDivElement;
  private readonly cinemaBannerEyebrowEl: HTMLDivElement;
  private readonly cinemaBannerTitleEl: HTMLDivElement;
  private readonly resizeObserver: ResizeObserver;

  private readonly galleryView: GalleryView;
  private readonly endCardView: EndCardView;
  private readonly instrumentViews = new Map<InstrumentId, InstrumentView>();

  private currentView: UIViewMode = 'gallery';
  private activeInstrument: InstrumentId = 'orbital';
  private demoMode: boolean;
  private manualSeekMode = false;
  private rafId: number | null = null;
  private unsubscribers: Array<() => void> = [];
  private heldKeys = new Map<string, number>();
  private octave = 3;
  private readonly onUserGesture?: () => void;
  private readonly enableBuiltinPianoKeys: boolean;
  private readonly keyboardInput?: KeyboardInputLike;

  constructor(container: HTMLElement, engine: EngineAdapter, options: MountUiOptions = {}) {
    this.container = container;
    this.engine = engine;
    this.demoMode = Boolean(options.demoMode);
    this.onUserGesture = options.onUserGesture;
    this.enableBuiltinPianoKeys = Boolean(options.enableBuiltinPianoKeys);
    this.keyboardInput = options.keyboardInput;

    this.rootEl = document.createElement('div');
    this.rootEl.className = `nbt-root${this.demoMode ? ' is-demo-mode' : ''}`;

    this.stageEl = document.createElement('div');
    this.stageEl.className = 'nbt-stage';

    this.viewSlotEl = document.createElement('div');
    this.viewSlotEl.className = 'nbt-camera-rig';
    this.viewSlotEl.style.width = '100%';
    this.viewSlotEl.style.height = '100%';
    this.stageEl.appendChild(this.viewSlotEl);

    // Cinema overlay layers (inert unless driven by applyDemoFrame)
    this.cinemaVignetteEl = document.createElement('div');
    this.cinemaVignetteEl.className = 'nbt-cinema-vignette';
    this.stageEl.appendChild(this.cinemaVignetteEl);

    this.cinemaRimEl = document.createElement('div');
    this.cinemaRimEl.className = 'nbt-cinema-rim';
    this.stageEl.appendChild(this.cinemaRimEl);

    this.cinemaBannerEl = document.createElement('div');
    this.cinemaBannerEl.className = 'nbt-cinema-banner';
    this.cinemaBannerEyebrowEl = document.createElement('div');
    this.cinemaBannerEyebrowEl.className = 'nbt-cinema-banner-eyebrow';
    this.cinemaBannerTitleEl = document.createElement('div');
    this.cinemaBannerTitleEl.className = 'nbt-cinema-banner-title';
    this.cinemaBannerEl.appendChild(this.cinemaBannerEyebrowEl);
    this.cinemaBannerEl.appendChild(this.cinemaBannerTitleEl);
    this.stageEl.appendChild(this.cinemaBannerEl);

    this.cinemaFlashEl = document.createElement('div');
    this.cinemaFlashEl.className = 'nbt-cinema-flash';
    this.stageEl.appendChild(this.cinemaFlashEl);

    this.cinemaFadeEl = document.createElement('div');
    this.cinemaFadeEl.className = 'nbt-cinema-fade';
    this.stageEl.appendChild(this.cinemaFadeEl);

    if (hasAnyPlaceholderAssets()) {
      const flag = document.createElement('div');
      flag.className = 'nbt-placeholder-flag';
      flag.textContent = `NB3 PLACEHOLDERS: ${ART_MANIFEST.summary.placeholder}/${ART_MANIFEST.summary.total} (AWAITING QUOTA RESET)`;
      this.stageEl.appendChild(flag);
    }

    this.rootEl.appendChild(this.stageEl);
    this.container.innerHTML = '';
    this.container.appendChild(this.rootEl);

    // Build Gallery & EndCard views
    this.galleryView = new GalleryView({
      instruments: INSTRUMENT_LIST,
      onSelectInstrument: (id) => {
        this.notifyGesture();
        this.selectInstrument(id);
      },
      onShowEndCard: () => this.showEndCard(),
    });

    this.endCardView = new EndCardView({
      onBackToGallery: () => {
        this.notifyGesture();
        this.showGallery();
      },
    });

    // ResizeObserver for crisp 16:9 stage fit
    this.resizeObserver = new ResizeObserver(() => this.updateStageScale());
    this.resizeObserver.observe(this.rootEl);
    this.updateStageScale();

    // Subscribe to AudioEngine events
    this.bindEngineEvents();
    if (this.keyboardInput) {
      this.unsubscribers.push(
        this.keyboardInput.onStateChange(({ octave }) => {
          this.octave = octave;
          this.instrumentViews.get(this.activeInstrument)?.setOctave(octave);
        }),
      );
    }
    this.bindWindowKeys();

    // Initial route
    if (options.initialInstrument) {
      this.activeInstrument = options.initialInstrument;
    }
    if (options.initialView === 'instrument') {
      this.selectInstrument(this.activeInstrument);
    } else if (options.initialView === 'endcard') {
      this.showEndCard();
    } else {
      this.showGallery();
    }

    // Start 60 fps live meter & display loop
    this.startLoop();
    void preloadAllArt();
  }

  private notifyGesture(): void {
    this.onUserGesture?.();
    if (!this.engine.isReady()) {
      void this.engine.init();
    }
  }

  private updateStageScale(): void {
    const rect = this.rootEl.getBoundingClientRect();
    const scale = Math.min(rect.width / 1920, rect.height / 1080);
    this.stageEl.style.transform = `scale(${Math.max(0.1, scale).toFixed(5)})`;
  }

  private getOrCreateInstrumentView(id: InstrumentId): InstrumentView {
    let view = this.instrumentViews.get(id);
    if (!view) {
      view = new InstrumentView({
        spec: INSTRUMENTS[id],
        engine: this.engine,
        onBackToGallery: () => this.showGallery(),
        onSwitchInstrument: (nextId) => this.selectInstrument(nextId),
        onOctaveChange: (oct) => {
          this.octave = oct;
          this.keyboardInput?.setOctave(oct);
        },
        onUserGesture: () => this.notifyGesture(),
      });
      this.instrumentViews.set(id, view);
    }
    return view;
  }

  showGallery(): void {
    if (this.currentView === 'instrument') {
      this.engine.allNotesOff(this.activeInstrument);
    }
    this.currentView = 'gallery';
    this.viewSlotEl.innerHTML = '';
    this.viewSlotEl.appendChild(this.galleryView.el);
  }

  selectInstrument(id: InstrumentId, skipEngineSwitch = false): void {
    this.activeInstrument = id;
    this.octave = INSTRUMENTS[id].defaultOctave;
    if (!skipEngineSwitch && this.engine.getActiveInstrument() !== id) {
      this.engine.setActiveInstrument(id);
    }
    const view = this.getOrCreateInstrumentView(id);
    view.syncFromEngine();
    view.setOctave(this.octave);
    this.currentView = 'instrument';
    this.viewSlotEl.innerHTML = '';
    this.viewSlotEl.appendChild(view.el);
  }

  showEndCard(): void {
    this.currentView = 'endcard';
    this.viewSlotEl.innerHTML = '';
    this.viewSlotEl.appendChild(this.endCardView.el);
  }

  setDemoMode(enabled: boolean): void {
    this.demoMode = enabled;
    this.rootEl.classList.toggle('is-demo-mode', enabled);
  }

  getActiveView(): UIViewMode {
    return this.currentView;
  }

  getActiveInstrument(): InstrumentId {
    return this.activeInstrument;
  }

  /**
   * Synchronous deterministic frame render for /?demo=1 & window.__demo.seek(t).
   * Guarantees crisp knob angles, pressed keys, drum pads, step playheads, and scope graphics
   * on the exact target frame without waiting for async rAF ticks.
   */
  applyDemoFrame(frame: DemoFrameStateLike, meterOverride?: Partial<MeterData>): void {
    this.manualSeekMode = true;
    this.setDemoMode(true);

    // Apply deterministic 3D cinema camera motion, optical flash, fade & trailer banner
    const cam = frame.camera;
    if (cam) {
      this.viewSlotEl.style.transform =
        `perspective(2200px) translate3d(${cam.tx.toFixed(2)}px, ${cam.ty.toFixed(2)}px, 0) ` +
        `scale(${cam.scale.toFixed(5)}) rotateX(${cam.rotX.toFixed(3)}deg) rotateY(${cam.rotY.toFixed(3)}deg)`;
      this.cinemaVignetteEl.style.opacity = cam.vignette.toFixed(3);
      this.cinemaRimEl.style.opacity = cam.accentGlow.toFixed(3);
      this.cinemaRimEl.style.setProperty('--cinema-accent', cam.accentColor);
      this.cinemaFlashEl.style.opacity = cam.flashWhite.toFixed(3);
      this.cinemaFadeEl.style.opacity = cam.fadeBlack.toFixed(3);
    } else {
      this.viewSlotEl.style.transform = '';
      this.cinemaVignetteEl.style.opacity = '0';
      this.cinemaRimEl.style.opacity = '0';
      this.cinemaFlashEl.style.opacity = '0';
      this.cinemaFadeEl.style.opacity = '0';
    }

    const banner = frame.banner;
    if (banner && banner.opacity > 0.005) {
      this.cinemaBannerEl.style.opacity = banner.opacity.toFixed(3);
      this.cinemaBannerEl.style.transform = `translate3d(-50%, ${banner.offsetY.toFixed(1)}px, 0)`;
      this.cinemaBannerEl.style.setProperty('--banner-accent', banner.accentColor);
      this.cinemaBannerEyebrowEl.textContent = banner.eyebrow;
      this.cinemaBannerTitleEl.textContent = banner.title;
    } else {
      this.cinemaBannerEl.style.opacity = '0';
    }

    if (frame.view === 'gallery') {
      if (this.currentView !== 'gallery') this.showGallery();
      this.galleryView.setDemoSelection(frame.galleryHighlight ?? null);
      return;
    }

    if (frame.view === 'endcard' || !frame.instrumentId) {
      if (this.currentView !== 'endcard') {
        this.showEndCard();
      }
      return;
    }

    if (this.currentView !== 'instrument' || this.activeInstrument !== frame.instrumentId) {
      this.selectInstrument(frame.instrumentId, true);
    }

    const view = this.getOrCreateInstrumentView(frame.instrumentId);
    if (frame.presetId) view.setPresetVisual(frame.presetId);
    view.applyParams(frame.params, true);
    view.setActiveNotes(frame.activeNotes);
    view.setStepVisual(frame.step16, frame.activePads);

    const meter: MeterData = {
      ...EMPTY_METER,
      currentStep: frame.step16,
      activeVoices: frame.activeNotes.length || frame.activePads.length,
      ...meterOverride,
    };
    view.drawDisplay(meter, frame.timeSec, frame.params);
  }

  resumeLiveLoop(): void {
    this.manualSeekMode = false;
  }

  private bindEngineEvents(): void {
    this.unsubscribers.push(
      this.engine.on('instrumentChange', ({ instrumentId }) => {
        if (this.currentView === 'instrument' && this.activeInstrument !== instrumentId) {
          this.selectInstrument(instrumentId, true);
        }
      }),
      this.engine.on('noteOn', ({ instrumentId, note }) => {
        this.instrumentViews.get(instrumentId)?.noteOnVisual(note);
      }),
      this.engine.on('noteOff', ({ instrumentId, note }) => {
        this.instrumentViews.get(instrumentId)?.noteOffVisual(note);
      }),
      this.engine.on('paramChange', ({ instrumentId, paramId, value }) => {
        this.instrumentViews.get(instrumentId)?.setParamVisual(paramId, value, true);
      }),
      this.engine.on('presetChange', ({ instrumentId, presetId }) => {
        const view = this.instrumentViews.get(instrumentId);
        if (view) {
          view.setPresetVisual(presetId);
          view.applyParams(this.engine.getAllParams(instrumentId), false);
        }
      }),
      this.engine.on('step', ({ instrumentId, step }) => {
        this.instrumentViews.get(instrumentId)?.setStepVisual(step);
      }),
      this.engine.on('midiStatus', ({ connected, devices }) => {
        this.galleryView.setMidiStatus(connected, devices);
      }),
    );
  }

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    // Quick-switch instruments with keys 1..8
    if (!e.metaKey && !e.ctrlKey && !e.altKey && e.key >= '1' && e.key <= '8') {
      const idx = Number(e.key) - 1;
      const spec = INSTRUMENT_LIST[idx];
      if (spec) {
        e.preventDefault();
        this.notifyGesture();
        this.selectInstrument(spec.id);
      }
      return;
    }

    if (e.key === 'Escape' && this.currentView !== 'gallery') {
      e.preventDefault();
      this.showGallery();
      return;
    }

    if (e.code === 'Space' && this.currentView === 'instrument') {
      const spec = INSTRUMENTS[this.activeInstrument];
      if (spec.hasSequencer) {
        e.preventDefault();
        this.notifyGesture();
        const cur = this.engine.getParam('playing', spec.id);
        this.engine.setParam('playing', cur >= 0.5 ? 0 : 1, spec.id);
        return;
      }
    }

    if (!this.enableBuiltinPianoKeys || this.currentView !== 'instrument') return;

    if (e.code === 'KeyZ') {
      this.octave = Math.max(1, this.octave - 1);
      this.instrumentViews.get(this.activeInstrument)?.setOctave(this.octave);
      return;
    }
    if (e.code === 'KeyX') {
      this.octave = Math.min(6, this.octave + 1);
      this.instrumentViews.get(this.activeInstrument)?.setOctave(this.octave);
      return;
    }

    const semi = QWERTY_SEMITONES[e.code];
    if (semi !== undefined && !e.repeat && !this.heldKeys.has(e.code)) {
      e.preventDefault();
      this.notifyGesture();
      const note = (this.octave + 1) * 12 + semi;
      this.heldKeys.set(e.code, note);
      this.engine.noteOn(note, 0.85, this.activeInstrument);
    }
  };

  private readonly onKeyUp = (e: KeyboardEvent): void => {
    const note = this.heldKeys.get(e.code);
    if (note !== undefined) {
      this.heldKeys.delete(e.code);
      this.engine.noteOff(note, this.activeInstrument);
    }
  };

  private bindWindowKeys(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
  }

  private startLoop(): void {
    const tick = (nowMs: number) => {
      if (!this.manualSeekMode && this.currentView === 'instrument') {
        const view = this.instrumentViews.get(this.activeInstrument);
        if (view) {
          const meter = this.engine.getMeterData();
          view.drawDisplay(meter, nowMs * 0.001);
        }
      }
      this.rafId = window.requestAnimationFrame(tick);
    };
    this.rafId = window.requestAnimationFrame(tick);
  }

  destroy(): void {
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.resizeObserver.disconnect();
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    for (const unsub of this.unsubscribers) unsub();
    this.unsubscribers = [];
    for (const view of this.instrumentViews.values()) view.dispose();
    this.instrumentViews.clear();
  }
}

export function mountNbtUi(
  container: HTMLElement,
  engine: EngineAdapter,
  options?: MountUiOptions,
): NbtAppShell {
  return new NbtAppShell(container, engine, options);
}
