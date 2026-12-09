// NBT VST PACK — Tactile NB3 Rotary Knob Component
// Vertical drag, Shift = fine (0.15x), double-click = reset, mouse wheel, keyboard arrows.
// Rotates NB3 knob cap sprite (-135deg..+135deg) over static NB3 dial ring + subtle LED arc.

import type { ParamSchema } from '@engine/types';
import { formatParamValue, normalizedToParam, paramToNormalized } from '@engine/params';

export interface KnobOptions {
  schema: ParamSchema;
  knobUrl: string;
  dialRingUrl: string;
  accentColor: string;
  sizePx?: number;
  showStepReadout?: boolean;
  onChange: (value: number) => void;
}

const MIN_ANGLE = -135;
const MAX_ANGLE = 135;
const ARC_RADIUS = 46;
const ARC_CIRCUMFERENCE = 2 * Math.PI * ARC_RADIUS;
const ARC_SWEEP_FRAC = 270 / 360;
const ARC_TOTAL_LEN = ARC_CIRCUMFERENCE * ARC_SWEEP_FRAC;

export class KnobControl {
  readonly el: HTMLDivElement;
  readonly schema: ParamSchema;
  private readonly hitEl: HTMLDivElement;
  private readonly capEl: HTMLImageElement;
  private readonly arcValueEl: SVGCircleElement;
  private readonly tooltipEl: HTMLDivElement;
  private readonly stepReadoutEl: HTMLDivElement | null = null;

  private value: number;
  private dragging = false;
  private dragStartY = 0;
  private dragStartNorm = 0;
  private autoHighlightTimer: number | null = null;
  private readonly onChange: (value: number) => void;

  constructor(opts: KnobOptions) {
    this.schema = opts.schema;
    this.value = opts.schema.default;
    this.onChange = opts.onChange;

    this.el = document.createElement('div');
    this.el.className = 'nbt-control-anchor';
    this.el.dataset.paramId = opts.schema.id;

    const sizePx = opts.sizePx ?? 102;

    this.tooltipEl = document.createElement('div');
    this.tooltipEl.className = 'nbt-tooltip';
    this.el.appendChild(this.tooltipEl);

    this.hitEl = document.createElement('div');
    this.hitEl.className = 'nbt-knob-hit';
    this.hitEl.style.setProperty('--knob-size', `${sizePx}px`);
    this.hitEl.tabIndex = 0;
    this.hitEl.setAttribute('role', 'slider');
    this.hitEl.setAttribute('aria-label', opts.schema.label);
    this.hitEl.setAttribute('aria-valuemin', String(opts.schema.min));
    this.hitEl.setAttribute('aria-valuemax', String(opts.schema.max));

    // NB3 engraved dial scale ring (static)
    const ringEl = document.createElement('img');
    ringEl.className = 'nbt-knob-ring';
    ringEl.src = opts.dialRingUrl;
    ringEl.alt = '';
    ringEl.draggable = false;
    this.hitEl.appendChild(ringEl);

    // Minimal 2.5px LED value arc indicator (live data state)
    const svgNS = 'http://www.w3.org/2000/svg';
    const arcSvg = document.createElementNS(svgNS, 'svg');
    arcSvg.setAttribute('class', 'nbt-knob-arc');
    arcSvg.setAttribute('viewBox', '0 0 100 100');

    const arcBg = document.createElementNS(svgNS, 'circle');
    arcBg.setAttribute('cx', '50');
    arcBg.setAttribute('cy', '50');
    arcBg.setAttribute('r', String(ARC_RADIUS));
    arcBg.setAttribute('fill', 'none');
    arcBg.setAttribute('stroke', 'rgba(0,0,0,0.32)');
    arcBg.setAttribute('stroke-width', '3');
    arcBg.setAttribute('stroke-dasharray', `${ARC_TOTAL_LEN.toFixed(2)} ${ARC_CIRCUMFERENCE.toFixed(2)}`);
    arcBg.setAttribute('stroke-linecap', 'round');
    arcBg.setAttribute('transform', 'rotate(135 50 50)');
    arcSvg.appendChild(arcBg);

    this.arcValueEl = document.createElementNS(svgNS, 'circle');
    this.arcValueEl.setAttribute('cx', '50');
    this.arcValueEl.setAttribute('cy', '50');
    this.arcValueEl.setAttribute('r', String(ARC_RADIUS));
    this.arcValueEl.setAttribute('fill', 'none');
    this.arcValueEl.setAttribute('stroke', opts.accentColor);
    this.arcValueEl.setAttribute('stroke-width', '3');
    this.arcValueEl.setAttribute('stroke-linecap', 'round');
    this.arcValueEl.setAttribute('transform', 'rotate(135 50 50)');
    this.arcValueEl.style.filter = `drop-shadow(0 0 4px ${opts.accentColor})`;
    arcSvg.appendChild(this.arcValueEl);
    this.hitEl.appendChild(arcSvg);

    // Static cast drop-shadow underneath cap (keeps studio lighting consistent while cap spins)
    const shadowEl = document.createElement('div');
    shadowEl.className = 'nbt-knob-shadow';
    this.hitEl.appendChild(shadowEl);

    // Rotatable NB3 knob cap sprite
    this.capEl = document.createElement('img');
    this.capEl.className = 'nbt-knob-cap';
    this.capEl.src = opts.knobUrl;
    this.capEl.alt = opts.schema.label;
    this.capEl.draggable = false;
    this.hitEl.appendChild(this.capEl);

    this.el.appendChild(this.hitEl);

    const labelEl = document.createElement('div');
    labelEl.className = 'nbt-control-label';
    labelEl.textContent = opts.schema.label;
    this.el.appendChild(labelEl);

    if (opts.showStepReadout || (opts.schema.options && opts.schema.options.length > 0)) {
      this.stepReadoutEl = document.createElement('div');
      this.stepReadoutEl.className = 'nbt-step-readout';
      this.el.appendChild(this.stepReadoutEl);
    }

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
      this.hitEl.classList.add('is-dragging');
      this.el.classList.add('is-active');
      this.hitEl.focus();
    });

    this.hitEl.addEventListener('pointermove', (e: PointerEvent) => {
      if (!this.dragging) return;
      const dy = this.dragStartY - e.clientY;
      const sensitivity = e.shiftKey ? 0.00085 : 0.0052;
      const nextNorm = Math.max(0, Math.min(1, this.dragStartNorm + dy * sensitivity));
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
      this.hitEl.classList.remove('is-dragging');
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
        if (this.schema.curve === 'step') {
          const step = this.schema.step ?? 1;
          const next = Math.max(this.schema.min, Math.min(this.schema.max, this.value + dir * step));
          if (next !== this.value) {
            this.value = next;
            this.render();
            this.onChange(this.value);
          }
          return;
        }
        const currNorm = paramToNormalized(this.schema, this.value);
        const delta = (e.shiftKey ? 0.008 : 0.035) * dir;
        const nextVal = normalizedToParam(this.schema, Math.max(0, Math.min(1, currNorm + delta)));
        if (nextVal !== this.value) {
          this.value = nextVal;
          this.render();
          this.onChange(this.value);
        }
      },
      { passive: false },
    );

    this.hitEl.addEventListener('keydown', (e: KeyboardEvent) => {
      let dir = 0;
      if (e.key === 'ArrowUp' || e.key === 'ArrowRight') dir = 1;
      else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') dir = -1;
      else if (e.key === 'Home') {
        e.preventDefault();
        this.value = this.schema.default;
        this.render();
        this.onChange(this.value);
        return;
      } else {
        return;
      }
      e.preventDefault();
      if (this.schema.curve === 'step') {
        const step = this.schema.step ?? 1;
        this.value = Math.max(this.schema.min, Math.min(this.schema.max, this.value + dir * step));
      } else {
        const currNorm = paramToNormalized(this.schema, this.value);
        const delta = (e.shiftKey ? 0.01 : 0.05) * dir;
        this.value = normalizedToParam(this.schema, Math.max(0, Math.min(1, currNorm + delta)));
      }
      this.render();
      this.onChange(this.value);
    });
  }

  setValue(next: number, highlight = false): void {
    const changed = Math.abs(next - this.value) > 1e-6;
    this.value = next;
    this.render();
    if (highlight && changed && !this.dragging) {
      this.hitEl.classList.add('is-automated');
      if (this.autoHighlightTimer !== null) {
        window.clearTimeout(this.autoHighlightTimer);
      }
      this.autoHighlightTimer = window.setTimeout(() => {
        this.hitEl.classList.remove('is-automated');
        this.autoHighlightTimer = null;
      }, 180);
    }
  }

  getValue(): number {
    return this.value;
  }

  private render(): void {
    const norm = paramToNormalized(this.schema, this.value);
    const angle = MIN_ANGLE + norm * (MAX_ANGLE - MIN_ANGLE);
    this.capEl.style.transform = `rotate(${angle.toFixed(2)}deg)`;

    const litLen = Math.max(0.01, norm * ARC_TOTAL_LEN);
    this.arcValueEl.setAttribute('stroke-dasharray', `${litLen.toFixed(2)} ${ARC_CIRCUMFERENCE.toFixed(2)}`);

    const formatted = formatParamValue(this.schema, this.value);
    this.tooltipEl.textContent = formatted;
    this.hitEl.setAttribute('aria-valuenow', String(this.value));
    this.hitEl.setAttribute('aria-valuetext', formatted);
    if (this.stepReadoutEl) {
      this.stepReadoutEl.textContent = formatted;
    }
  }
}
