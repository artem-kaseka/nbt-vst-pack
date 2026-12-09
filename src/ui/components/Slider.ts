// NBT VST PACK — Tactile NB3 Vertical Slider / Fader Component
// Vertical drag, Shift = fine, double-click = reset, mouse wheel.

import type { ParamSchema } from '@engine/types';
import { formatParamValue, normalizedToParam, paramToNormalized } from '@engine/params';

export interface SliderOptions {
  schema: ParamSchema;
  trackUrl: string;
  capUrl: string;
  heightPx?: number;
  onChange: (value: number) => void;
}

export class SliderControl {
  readonly el: HTMLDivElement;
  readonly schema: ParamSchema;
  private readonly hitEl: HTMLDivElement;
  private readonly capEl: HTMLImageElement;
  private readonly fillEl: HTMLDivElement;
  private readonly tooltipEl: HTMLDivElement;

  private value: number;
  private dragging = false;
  private dragStartY = 0;
  private dragStartNorm = 0;
  private readonly onChange: (value: number) => void;

  constructor(opts: SliderOptions) {
    this.schema = opts.schema;
    this.value = opts.schema.default;
    this.onChange = opts.onChange;

    this.el = document.createElement('div');
    this.el.className = 'nbt-control-anchor';
    this.el.dataset.paramId = opts.schema.id;

    this.tooltipEl = document.createElement('div');
    this.tooltipEl.className = 'nbt-tooltip';
    this.el.appendChild(this.tooltipEl);

    const heightPx = opts.heightPx ?? 242;
    this.hitEl = document.createElement('div');
    this.hitEl.className = 'nbt-slider-hit';
    this.hitEl.style.setProperty('--slider-h', `${heightPx}px`);
    this.hitEl.tabIndex = 0;
    this.hitEl.setAttribute('role', 'slider');
    this.hitEl.setAttribute('aria-label', opts.schema.label);

    const trackEl = document.createElement('img');
    trackEl.className = 'nbt-slider-track';
    trackEl.src = opts.trackUrl;
    trackEl.alt = '';
    trackEl.draggable = false;
    this.hitEl.appendChild(trackEl);

    this.fillEl = document.createElement('div');
    this.fillEl.className = 'nbt-slider-fill';
    this.hitEl.appendChild(this.fillEl);

    this.capEl = document.createElement('img');
    this.capEl.className = 'nbt-slider-cap';
    this.capEl.src = opts.capUrl;
    this.capEl.alt = opts.schema.label;
    this.capEl.draggable = false;
    this.hitEl.appendChild(this.capEl);

    this.el.appendChild(this.hitEl);

    const labelEl = document.createElement('div');
    labelEl.className = 'nbt-control-label';
    labelEl.textContent = opts.schema.label;
    this.el.appendChild(labelEl);

    this.bindEvents();
    this.render();
  }

  private bindEvents(): void {
    this.hitEl.addEventListener('pointerdown', (e: PointerEvent) => {
      if (e.button !== 0) return;
      e.preventDefault();
      this.dragging = true;
      this.dragStartY = e.clientY;
      this.dragStartNorm = paramToNormalized(this.schema, this.value);
      this.hitEl.setPointerCapture(e.pointerId);
      this.el.classList.add('is-active');
      this.hitEl.focus();
    });

    this.hitEl.addEventListener('pointermove', (e: PointerEvent) => {
      if (!this.dragging) return;
      const rect = this.hitEl.getBoundingClientRect();
      const travel = Math.max(60, rect.height * 0.8);
      const dy = this.dragStartY - e.clientY;
      const factor = e.shiftKey ? 0.18 : 1.0;
      const nextNorm = Math.max(0, Math.min(1, this.dragStartNorm + (dy / travel) * factor));
      const nextVal = normalizedToParam(this.schema, nextNorm);
      if (nextVal !== this.value) {
        this.value = nextVal;
        this.render();
        this.onChange(this.value);
      }
      if (e.shiftKey) {
        this.dragStartY = e.clientY;
        this.dragStartNorm = nextNorm;
      }
    });

    const endDrag = (e: PointerEvent) => {
      if (!this.dragging) return;
      this.dragging = false;
      this.el.classList.remove('is-active');
      if (this.hitEl.hasPointerCapture(e.pointerId)) {
        this.hitEl.releasePointerCapture(e.pointerId);
      }
    };

    this.hitEl.addEventListener('pointerup', endDrag);
    this.hitEl.addEventListener('pointercancel', endDrag);

    this.hitEl.addEventListener('dblclick', (e: MouseEvent) => {
      e.preventDefault();
      this.value = this.schema.default;
      this.render();
      this.onChange(this.value);
    });

    this.hitEl.addEventListener(
      'wheel',
      (e: WheelEvent) => {
        e.preventDefault();
        const dir = e.deltaY < 0 ? 1 : -1;
        const currNorm = paramToNormalized(this.schema, this.value);
        const delta = (e.shiftKey ? 0.01 : 0.04) * dir;
        const nextVal = normalizedToParam(this.schema, Math.max(0, Math.min(1, currNorm + delta)));
        if (nextVal !== this.value) {
          this.value = nextVal;
          this.render();
          this.onChange(this.value);
        }
      },
      { passive: false },
    );
  }

  setValue(next: number): void {
    this.value = next;
    this.render();
  }

  getValue(): number {
    return this.value;
  }

  private render(): void {
    const norm = paramToNormalized(this.schema, this.value);
    // Travel strictly inside the recessed fader slot (17% top .. 83% bottom)
    const topPct = 83 - norm * 66;
    this.capEl.style.top = `${topPct.toFixed(2)}%`;
    this.fillEl.style.height = `${(norm * 66).toFixed(2)}%`;

    const formatted = formatParamValue(this.schema, this.value);
    this.tooltipEl.textContent = formatted;
    this.hitEl.setAttribute('aria-valuenow', String(this.value));
    this.hitEl.setAttribute('aria-valuetext', formatted);
  }
}
