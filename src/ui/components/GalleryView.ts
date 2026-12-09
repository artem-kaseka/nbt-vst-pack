// NBT VST PACK — Studio Rack Gallery / Landing View
// Full-bleed NB3 gallery backdrop + 8 clickable NB3-skinned instrument rack cards.

import type { InstrumentId, InstrumentSpec } from '@engine/types';
import { getControlUrls, getGalleryCardUrl } from '../art';

export interface GalleryViewOptions {
  instruments: InstrumentSpec[];
  onSelectInstrument: (id: InstrumentId) => void;
  onShowEndCard?: () => void;
}

export class GalleryView {
  readonly el: HTMLDivElement;
  private readonly midiBadgeEl: HTMLDivElement;
  private readonly midiLedEl: HTMLDivElement;
  private readonly midiTextEl: HTMLSpanElement;

  constructor(opts: GalleryViewOptions) {
    const shared = getControlUrls();

    this.el = document.createElement('div');
    this.el.className = 'nbt-gallery';

    // NB3 Gallery / Studio Rack Wall Backdrop
    const bgImg = document.createElement('img');
    bgImg.className = 'nbt-backdrop-img';
    bgImg.src = shared.galleryBackdrop;
    bgImg.alt = 'NBT VST PACK studio hardware rack';
    bgImg.draggable = false;
    this.el.appendChild(bgImg);

    // Top-right status badges (AudioWorklet DSP + MIDI status)
    const header = document.createElement('div');
    header.className = 'nbt-gallery-header';

    const dspBadge = document.createElement('div');
    dspBadge.className = 'nbt-gallery-badge';
    dspBadge.textContent = '8 AUDIOWORKLET ENGINES • ZERO SAMPLES';
    header.appendChild(dspBadge);

    this.midiBadgeEl = document.createElement('div');
    this.midiBadgeEl.className = 'nbt-gallery-badge';
    this.midiLedEl = document.createElement('div');
    this.midiLedEl.className = 'nbt-led';
    this.midiTextEl = document.createElement('span');
    this.midiTextEl.textContent = 'KEYS + WEB MIDI';
    this.midiBadgeEl.appendChild(this.midiLedEl);
    this.midiBadgeEl.appendChild(this.midiTextEl);
    header.appendChild(this.midiBadgeEl);

    this.el.appendChild(header);

    // 4x2 Rack Grid of all 8 Instruments
    const grid = document.createElement('div');
    grid.className = 'nbt-gallery-grid';

    opts.instruments.forEach((inst, idx) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'nbt-rack-card';
      card.dataset.instrumentId = inst.id;
      card.style.setProperty('--card-accent', inst.accentColor);

      const artWrap = document.createElement('div');
      artWrap.className = 'nbt-rack-card-art';

      const img = document.createElement('img');
      img.src = getGalleryCardUrl(inst.id);
      img.alt = `${inst.name} — ${inst.subtitle}`;
      img.draggable = false;
      artWrap.appendChild(img);

      const numBadge = document.createElement('span');
      numBadge.className = 'nbt-rack-card-index';
      numBadge.textContent = `0${idx + 1}`;
      artWrap.appendChild(numBadge);
      card.appendChild(artWrap);

      const meta = document.createElement('div');
      meta.className = 'nbt-rack-card-meta';

      const titleRow = document.createElement('div');
      titleRow.className = 'nbt-rack-card-title-row';

      const nameEl = document.createElement('span');
      nameEl.className = 'nbt-rack-card-name';
      nameEl.textContent = inst.name;

      const catEl = document.createElement('span');
      catEl.className = 'nbt-rack-card-cat';
      catEl.textContent = inst.category;

      titleRow.appendChild(nameEl);
      titleRow.appendChild(catEl);
      meta.appendChild(titleRow);

      const matEl = document.createElement('div');
      matEl.className = 'nbt-rack-card-mat';
      matEl.textContent = inst.material;
      meta.appendChild(matEl);

      card.appendChild(meta);

      card.addEventListener('click', () => opts.onSelectInstrument(inst.id));
      grid.appendChild(card);
    });

    this.el.appendChild(grid);
  }

  setMidiStatus(connected: boolean, devices: string[]): void {
    this.midiLedEl.classList.toggle('is-lit', connected);
    this.midiTextEl.textContent =
      connected && devices.length > 0 ? `MIDI: ${devices[0].slice(0, 18)}` : 'KEYS + WEB MIDI';
  }
}
