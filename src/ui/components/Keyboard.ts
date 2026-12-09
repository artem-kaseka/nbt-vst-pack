// NBT VST PACK — On-Screen NB3-Skinned Piano Keyboard Component
// 25 keys (2 octaves + top C), drag glissando, velocity by vertical click, octave shift, live glow.

import { getKeySprites } from '../art';

export interface KeyboardOptions {
  keyStyle: 'classic' | 'dark';
  baseOctave: number;
  onNoteOn: (note: number, velocity: number) => void;
  onNoteOff: (note: number) => void;
  onOctaveChange?: (octave: number) => void;
}

const WHITE_OFFSETS = [0, 2, 4, 5, 7, 9, 11];
const BLACK_DEFS: Array<{ semi: number; whiteIdx: number }> = [
  { semi: 1, whiteIdx: 0 },
  { semi: 3, whiteIdx: 1 },
  { semi: 6, whiteIdx: 3 },
  { semi: 8, whiteIdx: 4 },
  { semi: 10, whiteIdx: 5 },
];

// Computer-keyboard hints matching worker-dsp KeyboardInput layout (A W S E D F T G Y H U J K O L P ;)
const QWERTY_HINTS: Record<number, string> = {
  0: 'A', 1: 'W', 2: 'S', 3: 'E', 4: 'D', 5: 'F',
  6: 'T', 7: 'G', 8: 'Y', 9: 'H', 10: 'U', 11: 'J',
  12: 'K', 13: 'O', 14: 'L', 15: 'P', 16: ';',
};

interface KeyElementRef {
  semiOffset: number;
  isBlack: boolean;
  el: HTMLDivElement;
  img: HTMLImageElement;
  label: HTMLSpanElement;
}

export class PianoKeyboard {
  readonly el: HTMLDivElement;
  private readonly octLabelEl: HTMLDivElement;
  private readonly keysWrapEl: HTMLDivElement;
  private readonly sprites: ReturnType<typeof getKeySprites>;
  private readonly keys: KeyElementRef[] = [];
  private readonly onNoteOn: (note: number, velocity: number) => void;
  private readonly onNoteOff: (note: number) => void;
  private readonly onOctaveChange?: (octave: number) => void;

  private baseOctave: number;
  private pointerDown = false;
  private pointerNote: number | null = null;
  private externalActiveNotes = new Set<number>();

  constructor(opts: KeyboardOptions) {
    this.sprites = getKeySprites(opts.keyStyle);
    this.baseOctave = opts.baseOctave;
    this.onNoteOn = opts.onNoteOn;
    this.onNoteOff = opts.onNoteOff;
    this.onOctaveChange = opts.onOctaveChange;

    this.el = document.createElement('div');
    this.el.className = 'nbt-kb-wrap';

    // Left compact octave / legend sidebar
    const sidebar = document.createElement('div');
    sidebar.className = 'nbt-kb-sidebar';

    this.octLabelEl = document.createElement('div');
    this.octLabelEl.className = 'nbt-kb-oct-label';
    sidebar.appendChild(this.octLabelEl);

    const octBtns = document.createElement('div');
    octBtns.className = 'nbt-kb-oct-btns';

    const btnDown = document.createElement('button');
    btnDown.type = 'button';
    btnDown.className = 'nbt-btn';
    btnDown.textContent = '−';
    btnDown.title = 'Octave Down (Z)';
    btnDown.addEventListener('click', () => this.setBaseOctave(this.baseOctave - 1, true));

    const btnUp = document.createElement('button');
    btnUp.type = 'button';
    btnUp.className = 'nbt-btn';
    btnUp.textContent = '+';
    btnUp.title = 'Octave Up (X)';
    btnUp.addEventListener('click', () => this.setBaseOctave(this.baseOctave + 1, true));

    octBtns.appendChild(btnDown);
    octBtns.appendChild(btnUp);
    sidebar.appendChild(octBtns);

    const hint = document.createElement('div');
    hint.className = 'nbt-kb-hint';
    hint.textContent = 'KEYS: A–;\nOCT: Z / X';
    sidebar.appendChild(hint);

    this.el.appendChild(sidebar);

    // 15 white keys (2 octaves + high C)
    this.keysWrapEl = document.createElement('div');
    this.keysWrapEl.className = 'nbt-kb-keys';
    this.buildKeys();
    this.el.appendChild(this.keysWrapEl);

    this.bindPointerEvents();
    this.updateLabels();
  }

  private buildKeys(): void {
    const whiteCount = 15;
    const whiteW = 100 / whiteCount;

    // White keys (0..14)
    let wIdx = 0;
    for (let oct = 0; oct < 2; oct++) {
      for (const semi of WHITE_OFFSETS) {
        const semiOffset = oct * 12 + semi;
        this.addKey(semiOffset, false, wIdx * whiteW, whiteW);
        wIdx++;
      }
    }
    // Top C (+24)
    this.addKey(24, false, wIdx * whiteW, whiteW);

    // Black keys
    const blackW = whiteW * 0.62;
    for (let oct = 0; oct < 2; oct++) {
      for (const def of BLACK_DEFS) {
        const semiOffset = oct * 12 + def.semi;
        const leftPct = (oct * 7 + def.whiteIdx + 1) * whiteW - blackW * 0.5;
        this.addKey(semiOffset, true, leftPct, blackW);
      }
    }
  }

  private addKey(semiOffset: number, isBlack: boolean, leftPct: number, widthPct: number): void {
    const keyEl = document.createElement('div');
    keyEl.className = isBlack ? 'nbt-key-black' : 'nbt-key-white';
    keyEl.style.left = `${leftPct.toFixed(4)}%`;
    keyEl.style.width = `${widthPct.toFixed(4)}%`;
    keyEl.dataset.semiOffset = String(semiOffset);

    const img = document.createElement('img');
    img.className = 'nbt-key-sprite';
    img.src = isBlack ? this.sprites.black : this.sprites.white;
    img.alt = '';
    img.draggable = false;
    keyEl.appendChild(img);

    const glow = document.createElement('div');
    glow.className = 'nbt-key-glow';
    keyEl.appendChild(glow);

    const label = document.createElement('span');
    label.className = 'nbt-key-cap-label';
    keyEl.appendChild(label);

    this.keysWrapEl.appendChild(keyEl);
    this.keys.push({ semiOffset, isBlack, el: keyEl, img, label });
  }

  private bindPointerEvents(): void {
    const getHitKey = (clientX: number, clientY: number): { note: number; velocity: number } | null => {
      const target = document.elementFromPoint(clientX, clientY);
      const keyEl = target?.closest<HTMLDivElement>('[data-semi-offset]');
      if (!keyEl || !this.keysWrapEl.contains(keyEl)) return null;
      const semi = Number(keyEl.dataset.semiOffset);
      const rect = keyEl.getBoundingClientRect();
      const relY = Math.max(0, Math.min(1, (clientY - rect.top) / Math.max(1, rect.height)));
      const velocity = Math.max(0.35, Math.min(1, 0.45 + relY * 0.55));
      return { note: this.baseMidi() + semi, velocity };
    };

    this.keysWrapEl.addEventListener('pointerdown', (e: PointerEvent) => {
      if (e.button !== 0) return;
      e.preventDefault();
      this.pointerDown = true;
      this.keysWrapEl.setPointerCapture(e.pointerId);
      const hit = getHitKey(e.clientX, e.clientY);
      if (hit) {
        this.pointerNote = hit.note;
        this.onNoteOn(hit.note, hit.velocity);
      }
    });

    this.keysWrapEl.addEventListener('pointermove', (e: PointerEvent) => {
      if (!this.pointerDown) return;
      const hit = getHitKey(e.clientX, e.clientY);
      const nextNote = hit?.note ?? null;
      if (nextNote !== this.pointerNote) {
        if (this.pointerNote !== null) {
          this.onNoteOff(this.pointerNote);
        }
        this.pointerNote = nextNote;
        if (hit) {
          this.onNoteOn(hit.note, hit.velocity);
        }
      }
    });

    const releasePointer = (e: PointerEvent) => {
      if (!this.pointerDown) return;
      this.pointerDown = false;
      if (this.pointerNote !== null) {
        this.onNoteOff(this.pointerNote);
        this.pointerNote = null;
      }
      if (this.keysWrapEl.hasPointerCapture(e.pointerId)) {
        this.keysWrapEl.releasePointerCapture(e.pointerId);
      }
    };

    this.keysWrapEl.addEventListener('pointerup', releasePointer);
    this.keysWrapEl.addEventListener('pointercancel', releasePointer);
  }

  private baseMidi(): number {
    return (this.baseOctave + 1) * 12;
  }

  setBaseOctave(oct: number, notify = false): void {
    const clamped = Math.max(1, Math.min(6, Math.round(oct)));
    if (clamped === this.baseOctave) return;
    this.baseOctave = clamped;
    this.updateLabels();
    this.renderPressedState();
    if (notify && this.onOctaveChange) {
      this.onOctaveChange(clamped);
    }
  }

  getBaseOctave(): number {
    return this.baseOctave;
  }

  setActiveNotes(notes: Iterable<number>): void {
    this.externalActiveNotes.clear();
    for (const n of notes) this.externalActiveNotes.add(n);
    this.renderPressedState();
  }

  private updateLabels(): void {
    this.octLabelEl.textContent = `C${this.baseOctave}–C${this.baseOctave + 2}`;
    for (const k of this.keys) {
      const hint = QWERTY_HINTS[k.semiOffset];
      if (hint) {
        k.label.textContent = hint;
        k.label.style.display = '';
      } else if (k.semiOffset === 24) {
        k.label.textContent = `C${this.baseOctave + 2}`;
        k.label.style.display = '';
      } else {
        k.label.style.display = 'none';
      }
    }
  }

  private renderPressedState(): void {
    const base = this.baseMidi();
    for (const k of this.keys) {
      const midi = base + k.semiOffset;
      // Also highlight folded octave notes if notes fall slightly outside 2-octave window during demo
      let pressed = this.externalActiveNotes.has(midi);
      if (!pressed && this.externalActiveNotes.size > 0) {
        for (const n of this.externalActiveNotes) {
          if (n < base && n >= base - 12 && n + 12 === midi) pressed = true;
          if (n > base + 24 && n <= base + 36 && n - 12 === midi) pressed = true;
        }
      }
      k.el.classList.toggle('is-pressed', pressed);
      k.img.src = k.isBlack
        ? pressed ? this.sprites.blackDown : this.sprites.black
        : pressed ? this.sprites.whiteDown : this.sprites.white;
    }
  }
}
