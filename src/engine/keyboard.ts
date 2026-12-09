// NBT VST PACK — Computer Keyboard Piano Controller (A-row / W-E-T-Y-U + Z/X octave + C/V velocity)

import type { AudioEngine } from './audioEngine.ts';
import { clamp } from './params.ts';
import { INSTRUMENTS } from './registry.ts';

// Standard DAW/Ableton computer-keyboard piano mapping (semitone offset from base C)
export const KEY_TO_SEMITONE: Record<string, number> = {
  KeyA: 0,  // C
  KeyW: 1,  // C#
  KeyS: 2,  // D
  KeyE: 3,  // D#
  KeyD: 4,  // E
  KeyF: 5,  // F
  KeyT: 6,  // F#
  KeyG: 7,  // G
  KeyY: 8,  // G#
  KeyH: 9,  // A
  KeyU: 10, // A#
  KeyJ: 11, // B
  KeyK: 12, // C (+1 oct)
  KeyO: 13, // C#
  KeyL: 14, // D
  KeyP: 15, // D#
  Semicolon: 16, // E
  Quote: 17,     // F
};

export interface KeyboardState {
  octave: number;
  velocity: number;
}

export class KeyboardInput {
  private engine: AudioEngine;
  private octave = 3;
  private velocity = 0.82;
  private attached = false;
  private heldKeys = new Map<string, number>(); // keyCode -> triggered MIDI note
  private listeners = new Set<(state: KeyboardState) => void>();
  private unsubInst: (() => void) | null = null;

  constructor(engine: AudioEngine) {
    this.engine = engine;
    const spec = INSTRUMENTS[engine.getActiveInstrument()];
    this.octave = spec.defaultOctave;
  }

  public attach(): void {
    if (this.attached || typeof window === 'undefined') return;
    this.attached = true;
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    this.unsubInst = this.engine.on('instrumentChange', ({ instrumentId }) => {
      this.releaseAllHeld();
      this.octave = INSTRUMENTS[instrumentId].defaultOctave;
      this.notify();
    });
  }

  public detach(): void {
    if (!this.attached || typeof window === 'undefined') return;
    this.attached = false;
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    this.releaseAllHeld();
    this.unsubInst?.();
    this.unsubInst = null;
  }

  public getOctave(): number {
    return this.octave;
  }

  public setOctave(oct: number): void {
    const next = clamp(Math.round(oct), 1, 6);
    if (next === this.octave) return;
    this.releaseAllHeld();
    this.octave = next;
    this.notify();
  }

  public getVelocity(): number {
    return this.velocity;
  }

  public setVelocity(vel: number): void {
    this.velocity = clamp(vel, 0.2, 1.0);
    this.notify();
  }

  public onStateChange(cb: (state: KeyboardState) => void): () => void {
    this.listeners.add(cb);
    return () => { this.listeners.delete(cb); };
  }

  private notify(): void {
    const st = { octave: this.octave, velocity: this.velocity };
    for (const cb of this.listeners) cb(st);
  }

  private isEditableTarget(target: EventTarget | null): boolean {
    if (!target || !(target instanceof HTMLElement)) return false;
    const tag = target.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (this.isEditableTarget(e.target)) return;

    if (e.code === 'KeyZ') {
      this.setOctave(this.octave - 1);
      return;
    }
    if (e.code === 'KeyX') {
      this.setOctave(this.octave + 1);
      return;
    }
    if (e.code === 'KeyC') {
      this.setVelocity(Math.round((this.velocity - 0.12) * 100) / 100);
      return;
    }
    if (e.code === 'KeyV') {
      this.setVelocity(Math.round((this.velocity + 0.12) * 100) / 100);
      return;
    }
    if (e.code === 'Escape') {
      this.releaseAllHeld();
      this.engine.allNotesOff();
      return;
    }

    const semi = KEY_TO_SEMITONE[e.code];
    if (semi === undefined) return;
    if (this.heldKeys.has(e.code)) return;

    const midiNote = clamp((this.octave + 1) * 12 + semi, 0, 127);
    this.heldKeys.set(e.code, midiNote);

    if (!this.engine.isReady()) {
      void this.engine.init().then(() => {
        if (this.heldKeys.get(e.code) === midiNote) {
          this.engine.noteOn(midiNote, this.velocity);
        }
      });
    } else {
      this.engine.noteOn(midiNote, this.velocity);
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    const midiNote = this.heldKeys.get(e.code);
    if (midiNote === undefined) return;
    this.heldKeys.delete(e.code);
    this.engine.noteOff(midiNote);
  };

  private handleBlur = (): void => {
    this.releaseAllHeld();
  };

  private releaseAllHeld(): void {
    for (const note of this.heldKeys.values()) {
      this.engine.noteOff(note);
    }
    this.heldKeys.clear();
  }
}
