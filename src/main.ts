// NBT VST PACK — Application Entrypoint (owned by lead)
// Wires AudioEngine, KeyboardInput, MidiInput, NbtAppShell, and /?demo=1 deterministic harness.

import {
  createAudioEngine,
  INSTRUMENTS,
  KeyboardInput,
  MidiInput,
} from '@engine/index';
import type { AudioEngine, InstrumentId } from '@engine/index';
import { mountNbtUi } from '@ui/index';
import type { NbtAppShell, UIViewMode } from '@ui/index';
import { DemoController } from './demo/demoController';

interface NbtDebugGlobal {
  engine: AudioEngine;
  keyboard: KeyboardInput;
  midi: MidiInput;
  ui: NbtAppShell;
  instruments: typeof INSTRUMENTS;
}

declare global {
  interface Window {
    __nbt?: NbtDebugGlobal;
  }
}

async function bootstrap(): Promise<void> {
  const appEl = document.getElementById('app');
  if (!appEl) {
    throw new Error('Missing #app root container');
  }

  const params = new URLSearchParams(window.location.search);
  const demoMode = params.get('demo') === '1' || params.get('demo') === 'true';
  const renderMode = params.get('render');
  const autoDownload = params.get('autodownload') !== '0';

  const requestedInst = params.get('instrument') as InstrumentId | null;
  const validInstrument =
    requestedInst && Object.prototype.hasOwnProperty.call(INSTRUMENTS, requestedInst)
      ? requestedInst
      : undefined;

  const requestedView = params.get('view') as UIViewMode | null;
  const initialView: UIViewMode =
    demoMode
      ? 'instrument'
      : requestedView === 'gallery' || requestedView === 'instrument' || requestedView === 'endcard'
        ? requestedView
        : validInstrument
          ? 'instrument'
          : 'gallery';

  const engine = createAudioEngine();
  const keyboard = new KeyboardInput(engine);
  const midi = new MidiInput(engine);

  if (validInstrument) {
    engine.setActiveInstrument(validInstrument);
  }

  const ui = mountNbtUi(appEl, engine, {
    initialView,
    initialInstrument: validInstrument ?? 'orbital',
    demoMode,
    keyboardInput: keyboard,
    enableBuiltinPianoKeys: false,
    onUserGesture: () => {
      if (!engine.isReady()) {
        void engine.init();
      }
    },
  });

  window.__nbt = { engine, keyboard, midi, ui, instruments: INSTRUMENTS };

  if (demoMode) {
    const controller = new DemoController(ui);
    await controller.init({
      autoRenderAudio: renderMode === 'audio' && autoDownload,
      autoDownload,
    });
    return;
  }

  // Interactive mode: attach computer keyboard & Web MIDI
  keyboard.attach();
  void midi.init();

  // Ensure AudioContext initializes cleanly on first pointer/key interaction
  const unlock = () => {
    if (!engine.isReady()) {
      void engine.init();
    }
    window.removeEventListener('pointerdown', unlock);
    window.removeEventListener('keydown', unlock);
  };
  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('keydown', unlock, { passive: true });
}

void bootstrap();
