// NBT VST PACK — FOUNDRY Tactile 8-Pad Drum Deck + 16-Step Sequencer
// Uses NB3 pad-off / pad-on / pad-active sprites.

import type { DrumPadSpec } from '@engine/types';
import { getControlUrls } from '../art';

export interface DrumRackOptions {
  pads: DrumPadSpec[];
  getPattern: () => number[][];
  onTriggerPad: (pad: DrumPadSpec, velocity: number) => void;
  onToggleStep: (voiceIndex: number, stepIndex: number, velocity: number) => void;
}

export class DrumRack {
  readonly el: HTMLDivElement;
  private readonly padEls: Array<{ btn: HTMLButtonElement; img: HTMLImageElement; pad: DrumPadSpec }> = [];
  private readonly stepEls: Array<{ btn: HTMLButtonElement; img: HTMLImageElement; step: number }> = [];
  private readonly sprites = getControlUrls();
  private readonly getPattern: () => number[][];
  private readonly onTriggerPad: (pad: DrumPadSpec, velocity: number) => void;
  private readonly onToggleStep: (voiceIndex: number, stepIndex: number, velocity: number) => void;

  private selectedVoice = 0;
  private currentStep = -1;
  private activePads = new Set<number>();

  constructor(opts: DrumRackOptions) {
    this.getPattern = opts.getPattern;
    this.onTriggerPad = opts.onTriggerPad;
    this.onToggleStep = opts.onToggleStep;

    this.el = document.createElement('div');
    this.el.className = 'nbt-drum-rack';

    // Top row: 8 tactile velocity pads
    const padsRow = document.createElement('div');
    padsRow.className = 'nbt-drum-pads-row';

    for (const pad of opts.pads) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'nbt-drum-pad';

      const img = document.createElement('img');
      img.className = 'nbt-drum-pad-img';
      img.src = this.sprites.padOff;
      img.alt = '';
      img.draggable = false;
      btn.appendChild(img);

      const textWrap = document.createElement('div');
      textWrap.className = 'nbt-drum-pad-text';
      const shortEl = document.createElement('span');
      shortEl.className = 'nbt-drum-pad-short';
      shortEl.textContent = pad.shortLabel;
      const nameEl = document.createElement('span');
      nameEl.className = 'nbt-drum-pad-name';
      nameEl.textContent = pad.label;
      textWrap.appendChild(shortEl);
      textWrap.appendChild(nameEl);
      btn.appendChild(textWrap);

      btn.addEventListener('pointerdown', (e: PointerEvent) => {
        e.preventDefault();
        this.selectedVoice = pad.index;
        this.onTriggerPad(pad, 0.92);
        this.render();
      });

      padsRow.appendChild(btn);
      this.padEls.push({ btn, img, pad });
    }

    this.el.appendChild(padsRow);

    // Bottom row: 16 illuminated NB3 step sequencer buttons
    const seqRow = document.createElement('div');
    seqRow.className = 'nbt-seq-row';

    for (let s = 0; s < 16; s++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'nbt-seq-step';

      const img = document.createElement('img');
      img.className = 'nbt-seq-step-img';
      img.src = this.sprites.padOff;
      img.alt = '';
      img.draggable = false;
      btn.appendChild(img);

      const num = document.createElement('span');
      num.className = 'nbt-seq-step-num';
      num.textContent = String(s + 1);
      btn.appendChild(num);

      btn.addEventListener('click', () => {
        const pattern = this.getPattern();
        const cur = pattern[this.selectedVoice]?.[s] ?? 0;
        const nextVel = cur > 0 ? 0 : 0.9;
        this.onToggleStep(this.selectedVoice, s, nextVel);
        this.render();
      });

      seqRow.appendChild(btn);
      this.stepEls.push({ btn, img, step: s });
    }

    this.el.appendChild(seqRow);
    this.render();
  }

  setState(currentStep: number, activePads: Iterable<number>): void {
    this.currentStep = currentStep;
    this.activePads.clear();
    for (const p of activePads) this.activePads.add(p);
    this.render();
  }

  render(): void {
    const pattern = this.getPattern();

    for (const item of this.padEls) {
      const isSelected = item.pad.index === this.selectedVoice;
      const isHit = this.activePads.has(item.pad.index);
      item.btn.classList.toggle('is-selected', isSelected);
      item.btn.classList.toggle('is-hit', isHit);
      item.img.src = isHit
        ? this.sprites.padActive
        : isSelected
          ? this.sprites.padOn
          : this.sprites.padOff;
    }

    const row = pattern[this.selectedVoice] ?? [];
    for (const item of this.stepEls) {
      const armed = (row[item.step] ?? 0) > 0;
      const isPlayhead = this.currentStep === item.step;
      item.btn.classList.toggle('is-playhead', isPlayhead);
      item.img.src = isPlayhead
        ? this.sprites.padActive
        : armed
          ? this.sprites.padOn
          : this.sprites.padOff;
    }
  }
}
