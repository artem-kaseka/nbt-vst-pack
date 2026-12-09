// NBT VST PACK — Demo Finale End-Card View
// Full-bleed 16:9 NB3 end-card studio poster.

import { getControlUrls } from '../art';

export interface EndCardViewOptions {
  onBackToGallery: () => void;
}

export class EndCardView {
  readonly el: HTMLDivElement;

  constructor(opts: EndCardViewOptions) {
    const shared = getControlUrls();

    this.el = document.createElement('div');
    this.el.className = 'nbt-endcard';

    const bgImg = document.createElement('img');
    bgImg.className = 'nbt-backdrop-img';
    bgImg.src = shared.endCard;
    bgImg.alt = 'NBT VST PACK — 8 Original DSP Instruments';
    bgImg.draggable = false;
    this.el.appendChild(bgImg);

    const overlay = document.createElement('div');
    overlay.className = 'nbt-endcard-overlay';

    const backBtn = document.createElement('button');
    backBtn.type = 'button';
    backBtn.className = 'nbt-btn';
    backBtn.textContent = 'EXPLORE INSTRUMENT RACK';
    backBtn.addEventListener('click', opts.onBackToGallery);
    overlay.appendChild(backBtn);

    this.el.appendChild(overlay);
  }
}
