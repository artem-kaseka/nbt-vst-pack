// NBT VST PACK — Full 16:9 Instrument Panel View
// Maps NB3 faceplate art, recessed live DisplayCanvas, NB3 knobs/sliders/switches,
// preset selector, MIDI LED, and Keyboard / DrumRack / Acid Step Strip.

import type { InstrumentId, InstrumentSpec, MeterData, ParamSchema } from '@engine/types';
import { getControlUrls, getDialRingUrl, getFaceplateUrl, getKnobUrl } from '../art';
import { INSTRUMENT_LAYOUTS } from '../layouts';
import type { EngineAdapter } from '../types';
import { DisplayCanvas } from './DisplayCanvas';
import { DrumRack } from './DrumRack';
import { KnobControl } from './Knob';
import { PianoKeyboard } from './Keyboard';
import { SliderControl } from './Slider';
import { ToggleSwitchControl } from './ToggleSwitch';

export interface InstrumentViewOptions {
  spec: InstrumentSpec;
  engine: EngineAdapter;
  onBackToGallery: () => void;
  onSwitchInstrument: (id: InstrumentId) => void;
  onOctaveChange?: (octave: number) => void;
  onUserGesture?: () => void;
}

type AnyControl = KnobControl | SliderControl | ToggleSwitchControl;

export class InstrumentView {
  readonly el: HTMLDivElement;
  readonly spec: InstrumentSpec;
  private readonly engine: EngineAdapter;
  private readonly display: DisplayCanvas;
  private readonly controls = new Map<string, AnyControl>();
  private readonly presetSelectEl: HTMLSelectElement;
  private readonly midiLedEl: HTMLDivElement;
  private readonly keyboard: PianoKeyboard | null = null;
  private readonly drumRack: DrumRack | null = null;
  private readonly acidStepEls: HTMLDivElement[] = [];

  private activeNotes = new Set<number>();
  private activePads = new Set<number>();
  private padReleaseTimers = new Map<number, number>();
  private currentStep = -1;
  private currentPresetName: string;
  private midiBlinkTimer: number | null = null;

  constructor(opts: InstrumentViewOptions) {
    this.spec = opts.spec;
    this.engine = opts.engine;
    this.currentPresetName = opts.spec.presets[0]?.name ?? 'Default';

    const layout = INSTRUMENT_LAYOUTS[opts.spec.id];
    const sharedArt = getControlUrls();

    this.el = document.createElement('div');
    this.el.className = `nbt-instrument-view nbt-tone-${layout.labelTone}`;
    this.el.style.position = 'relative';
    this.el.style.width = '100%';
    this.el.style.height = '100%';
    this.el.style.setProperty('--nbt-accent', opts.spec.accentColor);

    // 1. NB3 Faceplate Background (16:9)
    const fpImg = document.createElement('img');
    fpImg.className = 'nbt-backdrop-img';
    fpImg.src = getFaceplateUrl(opts.spec.id);
    fpImg.alt = `${opts.spec.name} hardware faceplate`;
    fpImg.draggable = false;
    this.el.appendChild(fpImg);

    // 2. Compact Hardware Preset / Utility Bar
    const topbar = document.createElement('div');
    topbar.className = 'nbt-topbar';

    const backBtn = document.createElement('button');
    backBtn.type = 'button';
    backBtn.className = 'nbt-btn';
    backBtn.textContent = '◀ RACK';
    backBtn.title = 'Return to Pack Gallery (Esc)';
    backBtn.addEventListener('click', () => {
      opts.onUserGesture?.();
      opts.onBackToGallery();
    });
    topbar.appendChild(backBtn);

    const prevPresetBtn = document.createElement('button');
    prevPresetBtn.type = 'button';
    prevPresetBtn.className = 'nbt-btn nbt-btn-icon';
    prevPresetBtn.textContent = '‹';
    prevPresetBtn.title = 'Previous Preset';
    prevPresetBtn.addEventListener('click', () => {
      opts.onUserGesture?.();
      this.stepPreset(-1);
    });
    topbar.appendChild(prevPresetBtn);

    this.presetSelectEl = document.createElement('select');
    this.presetSelectEl.className = 'nbt-preset-select';
    this.presetSelectEl.setAttribute('aria-label', 'Preset');
    for (const preset of opts.spec.presets) {
      const opt = document.createElement('option');
      opt.value = preset.id;
      opt.textContent = preset.name;
      this.presetSelectEl.appendChild(opt);
    }
    this.presetSelectEl.addEventListener('change', () => {
      opts.onUserGesture?.();
      this.engine.loadPreset(this.presetSelectEl.value, this.spec.id);
      this.syncFromEngine();
    });
    topbar.appendChild(this.presetSelectEl);

    const nextPresetBtn = document.createElement('button');
    nextPresetBtn.type = 'button';
    nextPresetBtn.className = 'nbt-btn nbt-btn-icon';
    nextPresetBtn.textContent = '›';
    nextPresetBtn.title = 'Next Preset';
    nextPresetBtn.addEventListener('click', () => {
      opts.onUserGesture?.();
      this.stepPreset(1);
    });
    topbar.appendChild(nextPresetBtn);

    const midiPill = document.createElement('div');
    midiPill.className = 'nbt-midi-pill';
    midiPill.title = 'MIDI / Note Activity';
    this.midiLedEl = document.createElement('div');
    this.midiLedEl.className = 'nbt-led';
    const midiTxt = document.createElement('span');
    midiTxt.textContent = 'MIDI';
    midiPill.appendChild(this.midiLedEl);
    midiPill.appendChild(midiTxt);
    topbar.appendChild(midiPill);

    this.el.appendChild(topbar);

    // 3. Recessed Live Display Canvas
    this.display = new DisplayCanvas();
    this.display.el.style.left = `${layout.displayRect.x}%`;
    this.display.el.style.top = `${layout.displayRect.y}%`;
    this.display.el.style.width = `${layout.displayRect.w}%`;
    this.display.el.style.height = `${layout.displayRect.h}%`;
    this.el.appendChild(this.display.el);

    // 4. Mapped NB3 Controls (Knobs, Vertical Faders, Toggle Switches)
    const controlsLayer = document.createElement('div');
    controlsLayer.className = 'nbt-controls-layer';

    const schemaById = new Map<string, ParamSchema>();
    for (const p of opts.spec.params) schemaById.set(p.id, p);

    const knobUrl = getKnobUrl(opts.spec.id);
    const dialUrl = getDialRingUrl(layout.dialStyle);

    for (const placement of layout.controls) {
      const schema = schemaById.get(placement.paramId);
      if (!schema) continue;

      const scale = placement.scale ?? 1.0;
      let ctrl: AnyControl;

      if (placement.kind === 'slider') {
        ctrl = new SliderControl({
          schema,
          trackUrl: sharedArt.sliderTrack,
          capUrl: sharedArt.sliderCap,
          heightPx: Math.round(240 * scale),
          onChange: (val) => {
            opts.onUserGesture?.();
            this.engine.setParam(schema.id, val, this.spec.id);
          },
        });
      } else if (placement.kind === 'switch') {
        ctrl = new ToggleSwitchControl({
          schema,
          offUrl: sharedArt.switchOff,
          onUrl: sharedArt.switchOn,
          sizePx: Math.round(86 * scale),
          onChange: (val) => {
            opts.onUserGesture?.();
            this.engine.setParam(schema.id, val, this.spec.id);
          },
        });
      } else {
        ctrl = new KnobControl({
          schema,
          knobUrl,
          dialRingUrl: dialUrl,
          accentColor: opts.spec.accentColor,
          sizePx: Math.round(98 * scale),
          showStepReadout: placement.kind === 'step-knob',
          onChange: (val) => {
            opts.onUserGesture?.();
            this.engine.setParam(schema.id, val, this.spec.id);
          },
        });
      }

      ctrl.el.style.left = `${placement.x}%`;
      ctrl.el.style.top = `${placement.y}%`;
      controlsLayer.appendChild(ctrl.el);
      this.controls.set(schema.id, ctrl);
    }

    this.el.appendChild(controlsLayer);

    // 5. Bottom Performance Bay (Keyboard / FOUNDRY DrumRack / BASALT Acid Strip + Keyboard)
    const bottomBay = document.createElement('div');
    bottomBay.className = 'nbt-bottom-bay';
    bottomBay.style.left = `${layout.bottomRect.x}%`;
    bottomBay.style.top = `${layout.bottomRect.y}%`;
    bottomBay.style.width = `${layout.bottomRect.w}%`;
    bottomBay.style.height = `${layout.bottomRect.h}%`;

    if (opts.spec.isDrumMachine && opts.spec.drumPads) {
      this.drumRack = new DrumRack({
        pads: opts.spec.drumPads,
        getPattern: () => this.engine.getDrumPattern?.() ?? [],
        onTriggerPad: (pad, velocity) => {
          opts.onUserGesture?.();
          this.engine.noteOn(pad.midiNote, velocity, this.spec.id);
          this.flashPad(pad.index);
        },
        onToggleStep: (voiceIdx, stepIdx, vel) => {
          opts.onUserGesture?.();
          this.engine.setDrumStep?.(voiceIdx, stepIdx, vel);
        },
      });
      bottomBay.appendChild(this.drumRack.el);
    } else {
      if (opts.spec.id === 'basalt') {
        const acidStrip = document.createElement('div');
        acidStrip.className = 'nbt-acid-steps';
        for (let i = 0; i < 16; i++) {
          const cell = document.createElement('div');
          cell.className = `nbt-acid-step${i % 4 === 0 ? ' is-beat' : ''}`;
          cell.textContent = String(i + 1);
          acidStrip.appendChild(cell);
          this.acidStepEls.push(cell);
        }
        bottomBay.appendChild(acidStrip);
      }

      this.keyboard = new PianoKeyboard({
        keyStyle: layout.keyStyle === 'classic' ? 'classic' : 'dark',
        baseOctave: opts.spec.defaultOctave,
        onNoteOn: (note, vel) => {
          opts.onUserGesture?.();
          this.engine.noteOn(note, vel, this.spec.id);
          this.blinkMidi();
        },
        onNoteOff: (note) => {
          this.engine.noteOff(note, this.spec.id);
        },
        onOctaveChange: (oct) => {
          opts.onOctaveChange?.(oct);
        },
      });
      this.keyboard.el.style.flex = '1';
      this.keyboard.el.style.minHeight = '0';
      bottomBay.appendChild(this.keyboard.el);
    }

    this.el.appendChild(bottomBay);

    // Keep reference for future instrument switcher shortcut if needed
    void opts.onSwitchInstrument;

    this.syncFromEngine();
  }

  private stepPreset(delta: number): void {
    const presets = this.spec.presets;
    if (presets.length === 0) return;
    const curIdx = Math.max(0, presets.findIndex((p) => p.id === this.presetSelectEl.value));
    const nextIdx = (curIdx + delta + presets.length) % presets.length;
    const nextPreset = presets[nextIdx];
    this.engine.loadPreset(nextPreset.id, this.spec.id);
    this.syncFromEngine();
  }

  syncFromEngine(): void {
    const params = this.engine.getAllParams(this.spec.id);
    this.applyParams(params, false);

    const activePresetId = this.engine.getActivePreset(this.spec.id);
    this.setPresetVisual(activePresetId);

    this.setActiveNotes(this.engine.getActiveNotes(this.spec.id));
  }

  applyParams(params: Record<string, number>, highlight = false): void {
    for (const [id, ctrl] of this.controls) {
      const val = params[id];
      if (typeof val === 'number') {
        if (ctrl instanceof KnobControl) {
          ctrl.setValue(val, highlight);
        } else {
          ctrl.setValue(val);
        }
      }
    }
  }

  setParamVisual(paramId: string, value: number, highlight = true): void {
    const ctrl = this.controls.get(paramId);
    if (!ctrl) return;
    if (ctrl instanceof KnobControl) {
      ctrl.setValue(value, highlight);
    } else {
      ctrl.setValue(value);
    }
  }

  setPresetVisual(presetId: string | null): void {
    if (!presetId) return;
    const match = this.spec.presets.find((p) => p.id === presetId);
    if (match) {
      this.presetSelectEl.value = match.id;
      this.currentPresetName = match.name;
    }
  }

  setActiveNotes(notes: Iterable<number>): void {
    this.activeNotes.clear();
    for (const n of notes) this.activeNotes.add(n);
    this.keyboard?.setActiveNotes(this.activeNotes);
    if (this.activeNotes.size > 0) this.blinkMidi();
  }

  noteOnVisual(note: number): void {
    this.activeNotes.add(note);
    this.keyboard?.setActiveNotes(this.activeNotes);
    this.blinkMidi();

    if (this.spec.isDrumMachine && this.spec.drumPads) {
      const pad = this.spec.drumPads.find((p) => p.midiNote === note);
      if (pad) this.flashPad(pad.index);
    }
  }

  noteOffVisual(note: number): void {
    this.activeNotes.delete(note);
    this.keyboard?.setActiveNotes(this.activeNotes);
  }

  setOctave(oct: number): void {
    this.keyboard?.setBaseOctave(oct, false);
  }

  setStepVisual(step: number, activePads?: Iterable<number>): void {
    this.currentStep = step;
    if (activePads !== undefined) {
      this.activePads.clear();
      for (const p of activePads) this.activePads.add(p);
    }
    this.drumRack?.setState(this.currentStep, this.activePads);
    if (this.acidStepEls.length === 16) {
      for (let i = 0; i < 16; i++) {
        this.acidStepEls[i].classList.toggle('is-current', i === step);
      }
    }
  }

  flashPad(padIndex: number): void {
    this.activePads.add(padIndex);
    this.drumRack?.setState(this.currentStep, this.activePads);
    const prev = this.padReleaseTimers.get(padIndex);
    if (prev !== undefined) window.clearTimeout(prev);
    const tid = window.setTimeout(() => {
      this.activePads.delete(padIndex);
      this.padReleaseTimers.delete(padIndex);
      this.drumRack?.setState(this.currentStep, this.activePads);
    }, 110);
    this.padReleaseTimers.set(padIndex, tid);
  }

  blinkMidi(): void {
    this.midiLedEl.classList.add('is-lit');
    if (this.midiBlinkTimer !== null) window.clearTimeout(this.midiBlinkTimer);
    this.midiBlinkTimer = window.setTimeout(() => {
      this.midiLedEl.classList.remove('is-lit');
      this.midiBlinkTimer = null;
    }, 120);
  }

  drawDisplay(meter: MeterData, timeSec: number, paramsOverride?: Record<string, number>): void {
    const params = paramsOverride ?? this.collectCurrentParams();
    this.display.draw({
      spec: this.spec,
      params,
      meter,
      activeNotes: this.activeNotes,
      activePads: this.activePads,
      presetName: this.currentPresetName,
      timeSec,
      octave: this.keyboard?.getBaseOctave() ?? this.spec.defaultOctave,
    });
  }

  private collectCurrentParams(): Record<string, number> {
    const out: Record<string, number> = {};
    for (const [id, ctrl] of this.controls) {
      out[id] = ctrl.getValue();
    }
    return out;
  }

  dispose(): void {
    for (const tid of this.padReleaseTimers.values()) window.clearTimeout(tid);
    this.padReleaseTimers.clear();
    if (this.midiBlinkTimer !== null) window.clearTimeout(this.midiBlinkTimer);
  }
}
