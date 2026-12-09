// NBT VST PACK — Tactile NB3 Hardware Toggle Switch Component

import type { ParamSchema } from '@engine/types';
import { formatParamValue } from '@engine/params';

export interface ToggleSwitchOptions {
  schema: ParamSchema;
  offUrl: string;
  onUrl: string;
  sizePx?: number;
  onChange: (value: number) => void;
}

export class ToggleSwitchControl {
  readonly el: HTMLDivElement;
  readonly schema: ParamSchema;
  private readonly hitEl: HTMLDivElement;
  private readonly imgEl: HTMLImageElement;
  private readonly readoutEl: HTMLDivElement;
  private readonly tooltipEl: HTMLDivElement;
  private readonly offUrl: string;
  private readonly onUrl: string;
  private readonly onChange: (value: number) => void;
  private value: number;

  constructor(opts: ToggleSwitchOptions) {
    this.schema = opts.schema;
    this.offUrl = opts.offUrl;
    this.onUrl = opts.onUrl;
    this.value = opts.schema.default;
    this.onChange = opts.onChange;

    this.el = document.createElement('div');
    this.el.className = 'nbt-control-anchor';
    this.el.dataset.paramId = opts.schema.id;

    this.tooltipEl = document.createElement('div');
    this.tooltipEl.className = 'nbt-tooltip';
    this.el.appendChild(this.tooltipEl);

    this.hitEl = document.createElement('div');
    this.hitEl.className = 'nbt-switch-hit';
    this.hitEl.style.setProperty('--switch-size', `${opts.sizePx ?? 86}px`);
    this.hitEl.tabIndex = 0;
    this.hitEl.setAttribute('role', 'switch');
    this.hitEl.setAttribute('aria-label', opts.schema.label);

    this.imgEl = document.createElement('img');
    this.imgEl.className = 'nbt-switch-img';
    this.imgEl.alt = opts.schema.label;
    this.imgEl.draggable = false;
    this.hitEl.appendChild(this.imgEl);
    this.el.appendChild(this.hitEl);

    const labelEl = document.createElement('div');
    labelEl.className = 'nbt-control-label';
    labelEl.textContent = opts.schema.label;
    this.el.appendChild(labelEl);

    this.readoutEl = document.createElement('div');
    this.readoutEl.className = 'nbt-step-readout';
    this.el.appendChild(this.readoutEl);

    const toggle = () => {
      this.value = this.value >= 0.5 ? 0 : 1;
      this.render();
      this.onChange(this.value);
    };

    this.hitEl.addEventListener('click', toggle);
    this.hitEl.addEventListener('keydown', (e: KeyboardEvent) => {
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        toggle();
      }
    });

    this.render();
  }

  setValue(next: number): void {
    this.value = next >= 0.5 ? 1 : 0;
    this.render();
  }

  getValue(): number {
    return this.value;
  }

  private render(): void {
    const isOn = this.value >= 0.5;
    this.imgEl.src = isOn ? this.onUrl : this.offUrl;
    this.hitEl.setAttribute('aria-checked', String(isOn));
    const txt = formatParamValue(this.schema, this.value);
    this.readoutEl.textContent = txt;
    this.tooltipEl.textContent = `${this.schema.label}: ${txt}`;
  }
}
