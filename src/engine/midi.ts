// NBT VST PACK — Web MIDI Input Controller
// Supports Note On/Off, Velocity, 14-bit Pitch Bend, Mod Wheel (CC1), Sustain Pedal (CC64),
// and All Notes Off (CC123) with hot-plug device detection and graceful fallback.

import type { AudioEngine } from './audioEngine.ts';

interface MidiMessageEventLike {
  data: Uint8Array | null;
}

interface MidiInputPortLike {
  id: string;
  name?: string | null;
  state: string;
  onmidimessage: ((event: MidiMessageEventLike) => void) | null;
}

interface MidiAccessLike {
  inputs: Map<string, MidiInputPortLike>;
  onstatechange: (() => void) | null;
}

export class MidiInput {
  private engine: AudioEngine;
  private access: MidiAccessLike | null = null;
  private sustainDown = false;
  private sustainedNotes = new Set<number>();

  constructor(engine: AudioEngine) {
    this.engine = engine;
  }

  public async init(): Promise<{ supported: boolean; devices: string[] }> {
    if (typeof navigator === 'undefined') {
      return { supported: false, devices: [] };
    }
    const nav = navigator as unknown as {
      requestMIDIAccess?: (opts?: { sysex?: boolean }) => Promise<MidiAccessLike>;
    };
    if (typeof nav.requestMIDIAccess !== 'function') {
      this.engine.emitMidiStatus(false, []);
      return { supported: false, devices: [] };
    }

    try {
      const access = await nav.requestMIDIAccess({ sysex: false });
      this.access = access;
      access.onstatechange = () => this.bindInputs();
      const devices = this.bindInputs();
      return { supported: true, devices };
    } catch {
      this.engine.emitMidiStatus(false, []);
      return { supported: false, devices: [] };
    }
  }

  public getDevices(): string[] {
    if (!this.access) return [];
    const names: string[] = [];
    for (const input of this.access.inputs.values()) {
      if (input.state === 'connected') {
        names.push(input.name || input.id);
      }
    }
    return names;
  }

  private bindInputs(): string[] {
    if (!this.access) return [];
    const devices: string[] = [];
    for (const input of this.access.inputs.values()) {
      if (input.state === 'connected') {
        devices.push(input.name || input.id);
        input.onmidimessage = this.handleMessage;
      } else {
        input.onmidimessage = null;
      }
    }
    this.engine.emitMidiStatus(devices.length > 0, devices);
    return devices;
  }

  private handleMessage = (event: MidiMessageEventLike): void => {
    const data = event.data;
    if (!data || data.length < 2) return;

    const status = data[0] & 0xf0;
    const d1 = data[1] & 0x7f;
    const d2 = data.length > 2 ? data[2] & 0x7f : 0;

    if (!this.engine.isReady()) {
      void this.engine.init();
    }

    switch (status) {
      case 0x90: { // Note On (velocity 0 = Note Off)
        if (d2 > 0) {
          this.sustainedNotes.delete(d1);
          this.engine.noteOn(d1, d2 / 127);
        } else {
          this.handleNoteOff(d1);
        }
        break;
      }
      case 0x80: { // Note Off
        this.handleNoteOff(d1);
        break;
      }
      case 0xb0: { // Control Change
        if (d1 === 1) {
          // Mod Wheel (CC1)
          this.engine.setModWheel(d2 / 127);
        } else if (d1 === 64) {
          // Sustain Pedal (CC64)
          const down = d2 >= 64;
          if (this.sustainDown && !down) {
            this.sustainDown = false;
            for (const note of this.sustainedNotes) {
              this.engine.noteOff(note);
            }
            this.sustainedNotes.clear();
          } else {
            this.sustainDown = down;
          }
        } else if (d1 === 120 || d1 === 123) {
          // All Sound Off / All Notes Off
          this.sustainedNotes.clear();
          this.sustainDown = false;
          this.engine.allNotesOff();
        }
        break;
      }
      case 0xe0: { // 14-bit Pitch Bend
        const val14 = (d2 << 7) | d1;
        const norm = (val14 - 8192) / 8192;
        this.engine.setPitchBend(norm);
        break;
      }
    }
  };

  private handleNoteOff(note: number): void {
    if (this.sustainDown) {
      this.sustainedNotes.add(note);
    } else {
      this.engine.noteOff(note);
    }
  }

  public dispose(): void {
    if (this.access) {
      this.access.onstatechange = null;
      for (const input of this.access.inputs.values()) {
        input.onmidimessage = null;
      }
      this.access = null;
    }
    this.sustainedNotes.clear();
    this.sustainDown = false;
  }
}
