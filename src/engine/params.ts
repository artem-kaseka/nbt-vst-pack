// NBT VST PACK — Parameter Curve, Normalization, Clamping & Formatting Utilities

import type { ParamSchema } from './types.ts';

export function clamp(value: number, min: number, max: number): number {
  if (Number.isNaN(value)) return min;
  return value < min ? min : value > max ? max : value;
}

export function clampParamValue(schema: ParamSchema, value: number): number {
  const clamped = clamp(value, schema.min, schema.max);
  if (schema.curve === 'step' || (schema.step && schema.step > 0)) {
    const step = schema.step ?? 1;
    return clamp(Math.round((clamped - schema.min) / step) * step + schema.min, schema.min, schema.max);
  }
  return clamped;
}

/** Map a real parameter value into normalized [0, 1] knob space. */
export function paramToNormalized(schema: ParamSchema, value: number): number {
  const v = clampParamValue(schema, value);
  if (schema.max === schema.min) return 0;

  switch (schema.curve) {
    case 'log': {
      const safeMin = Math.max(schema.min, 1e-6);
      const safeMax = Math.max(schema.max, safeMin * 1.0001);
      const safeV = clamp(v, safeMin, safeMax);
      return Math.log(safeV / safeMin) / Math.log(safeMax / safeMin);
    }
    case 'exp': {
      const linear = (v - schema.min) / (schema.max - schema.min);
      return Math.sqrt(clamp(linear, 0, 1));
    }
    case 'step':
    case 'linear':
    default:
      return (v - schema.min) / (schema.max - schema.min);
  }
}

/** Map a normalized [0, 1] knob position back into real parameter space. */
export function normalizedToParam(schema: ParamSchema, norm: number): number {
  const n = clamp(norm, 0, 1);
  if (schema.max === schema.min) return schema.min;

  let raw: number;
  switch (schema.curve) {
    case 'log': {
      const safeMin = Math.max(schema.min, 1e-6);
      const safeMax = Math.max(schema.max, safeMin * 1.0001);
      raw = safeMin * Math.pow(safeMax / safeMin, n);
      break;
    }
    case 'exp': {
      raw = schema.min + (schema.max - schema.min) * (n * n);
      break;
    }
    case 'step':
    case 'linear':
    default:
      raw = schema.min + (schema.max - schema.min) * n;
      break;
  }

  return clampParamValue(schema, raw);
}

/** Format a parameter value into a concise, musical UI readout string. */
export function formatParamValue(schema: ParamSchema, value: number): string {
  const v = clampParamValue(schema, value);

  if (schema.options && schema.options.length > 0) {
    const idx = clamp(Math.round(v - schema.min), 0, schema.options.length - 1);
    return schema.options[idx] ?? String(idx);
  }

  if (schema.id === 'vowel') {
    const vowels = ['A', 'E', 'I', 'O', 'U'];
    const idx = Math.floor(clamp(v, 0, 3.999));
    const frac = v - idx;
    if (frac < 0.15) return vowels[idx];
    if (frac > 0.85) return vowels[Math.min(4, idx + 1)];
    return `${vowels[idx]}→${vowels[Math.min(4, idx + 1)]}`;
  }

  if (schema.curve === 'step' && schema.min === 0 && schema.max === 1) {
    return v >= 0.5 ? 'ON' : 'OFF';
  }

  switch (schema.unit) {
    case 'Hz':
      if (v >= 1000) return `${(v / 1000).toFixed(v >= 10000 ? 1 : 2)} kHz`;
      if (v >= 100) return `${Math.round(v)} Hz`;
      return `${v.toFixed(1)} Hz`;
    case 's':
      if (v < 0.1) return `${Math.round(v * 1000)} ms`;
      if (v < 1) return `${Math.round(v * 1000)} ms`;
      return `${v.toFixed(2)} s`;
    case '%': {
      if (schema.min < 0 && schema.max > 0) {
        const pct = Math.round(v * 100);
        return `${pct > 0 ? '+' : ''}${pct}%`;
      }
      const denom = schema.max <= 1 ? 1 : schema.max;
      return `${Math.round((v / denom) * 100)}%`;
    }
    case 'st': {
      const r = Math.round(v * 10) / 10;
      const str = Number.isInteger(r) ? `${r}` : r.toFixed(1);
      return `${r > 0 ? '+' : ''}${str} st`;
    }
    case 'BPM':
      return `${Math.round(v)} BPM`;
    case '/s':
      return `${Math.round(v)} /s`;
    case 'x':
      return `${v.toFixed(2)}x`;
    default:
      return Number.isInteger(v) ? String(v) : v.toFixed(2);
  }
}

export function midiToFreq(note: number): number {
  return 440 * Math.pow(2, (note - 69) / 12);
}

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

export function midiToNoteName(note: number): string {
  const n = clamp(Math.round(note), 0, 127);
  const octave = Math.floor(n / 12) - 1;
  return `${NOTE_NAMES[n % 12]}${octave}`;
}
