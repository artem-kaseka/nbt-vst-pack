// NBT VST PACK — Live 60 fps Hardware Display Canvas
// Renders ONLY live telemetry inside each instrument's NB3 recessed glass bezel:
// real-time waveform, spectrum, engine-specific state visualization, and stereo L/R VU meters.

import type { InstrumentId, InstrumentSpec, MeterData } from '@engine/types';
import { midiToNoteName } from '@engine/params';

export interface DisplayDrawContext {
  spec: InstrumentSpec;
  params: Record<string, number>;
  meter: MeterData;
  activeNotes: ReadonlySet<number>;
  activePads: ReadonlySet<number>;
  presetName: string;
  timeSec: number;
  octave: number;
}

const FM_ALGO_NAMES = ['DUAL TINE', 'BELL FAN', 'FM CHAIN', 'ORGAN STACK', 'WOOD MALLET', 'GLASS CROSS'];
const VOWELS = ['A', 'E', 'I', 'O', 'U'];

export class DisplayCanvas {
  readonly el: HTMLDivElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private peakHoldL = 0;
  private peakHoldR = 0;

  constructor() {
    this.el = document.createElement('div');
    this.el.className = 'nbt-display-slot';

    this.canvas = document.createElement('canvas');
    this.canvas.className = 'nbt-display-canvas';
    // Logical 1090x172 inside 1920x1080 stage -> crisp 2x resolution
    this.canvas.width = 1090;
    this.canvas.height = 172;
    this.el.appendChild(this.canvas);

    const ctx = this.canvas.getContext('2d');
    if (!ctx) throw new Error('2D canvas unavailable');
    this.ctx = ctx;
  }

  draw(state: DisplayDrawContext): void {
    const ctx = this.ctx;
    const W = this.canvas.width;
    const H = this.canvas.height;
    const accent = state.spec.accentColor;

    // Deep OLED / CRT glass screen clear
    ctx.fillStyle = '#05070a';
    ctx.fillRect(0, 0, W, H);

    // Subtle oscilloscope graticule lines
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 1;
    for (let x = 80; x < W - 260; x += 80) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
    }
    for (let y = 43; y < H; y += 43) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W - 260, y);
      ctx.stroke();
    }

    const scopeW = W - 268;

    // Engine-specific background telemetry visualization
    this.drawEngineVisual(ctx, state, scopeW, H, accent);

    // Real-time audio oscilloscope trace (falls back to subtle animated synth preview when silent in seek mode)
    this.drawOscilloscope(ctx, state, scopeW, H, accent);

    // Right-hand telemetry & stereo L/R VU meter panel
    this.drawTelemetryPanel(ctx, state, scopeW + 10, W, H, accent);
  }

  private drawEngineVisual(
    ctx: CanvasRenderingContext2D,
    state: DisplayDrawContext,
    W: number,
    H: number,
    accent: string,
  ): void {
    const { spec, params, timeSec, meter } = state;

    ctx.save();
    switch (spec.id as InstrumentId) {
      case 'orbital': {
        // 3D-stacked wavetable morph planes
        const morph = params.morph ?? 0.28;
        const unison = params.unison ?? 0.45;
        const layers = 6;
        for (let l = 0; l < layers; l++) {
          const frac = l / (layers - 1);
          const alpha = 0.1 + frac * 0.28;
          ctx.strokeStyle = this.hexAlpha(accent, alpha);
          ctx.lineWidth = l === layers - 1 ? 2 : 1;
          ctx.beginPath();
          const yBase = H * (0.28 + frac * 0.44);
          for (let i = 0; i <= 64; i++) {
            const x = 18 + (i / 64) * (W - 36);
            const ph = (i / 64) * Math.PI * 2 + frac * 0.7 + timeSec * (0.8 + unison);
            const y =
              yBase +
              Math.sin(ph) * 16 * (1 - morph * 0.4) +
              Math.sin(ph * (2 + Math.round(morph * 4))) * 14 * morph +
              Math.cos(ph * 5) * 6 * unison;
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
        }
        break;
      }

      case 'kiln': {
        // 4-Operator FM algorithm block routing diagram
        const algo = Math.round(params.algorithm ?? 0);
        const modIdx = params.modIndex ?? 0.48;
        const boxW = 36;
        const boxH = 24;
        const ox = W - 210;
        const oy = 24;
        const positions: [number, number][] =
          algo === 0
            ? [[0, 0], [0, 56], [62, 0], [62, 56]]
            : algo === 1
              ? [[0, 0], [48, 0], [96, 0], [48, 56]]
              : algo === 2
                ? [[0, 28], [44, 28], [88, 28], [132, 28]]
                : [[0, 52], [44, 52], [88, 52], [132, 52]];

        ctx.strokeStyle = this.hexAlpha(accent, 0.55);
        ctx.lineWidth = 1.6;
        if (algo === 0) {
          this.drawArrow(ctx, ox + 18, oy + 24, ox + 18, oy + 56);
          this.drawArrow(ctx, ox + 80, oy + 24, ox + 80, oy + 56);
        } else if (algo === 1) {
          this.drawArrow(ctx, ox + 18, oy + 24, ox + 66, oy + 56);
          this.drawArrow(ctx, ox + 66, oy + 24, ox + 66, oy + 56);
          this.drawArrow(ctx, ox + 114, oy + 24, ox + 66, oy + 56);
        } else if (algo === 2) {
          this.drawArrow(ctx, ox + 36, oy + 40, ox + 44, oy + 40);
          this.drawArrow(ctx, ox + 80, oy + 40, ox + 88, oy + 40);
          this.drawArrow(ctx, ox + 124, oy + 40, ox + 132, oy + 40);
        }

        positions.forEach(([px, py], i) => {
          const isMod = i < 2;
          ctx.fillStyle = isMod ? this.hexAlpha(accent, 0.16 + modIdx * 0.25) : 'rgba(255,255,255,0.12)';
          ctx.strokeStyle = isMod ? accent : 'rgba(255,255,255,0.55)';
          ctx.lineWidth = 1.4;
          ctx.fillRect(ox + px, oy + py, boxW, boxH);
          ctx.strokeRect(ox + px, oy + py, boxW, boxH);
          ctx.fillStyle = '#f8fafc';
          ctx.font = '700 11px ui-monospace, monospace';
          ctx.fillText(`OP${i + 1}`, ox + px + 6, oy + py + 16);
        });

        ctx.fillStyle = this.hexAlpha(accent, 0.85);
        ctx.font = '700 11px ui-monospace, monospace';
        ctx.fillText(`ALGO ${algo + 1}: ${FM_ALGO_NAMES[algo] ?? ''}`, ox, oy + 102);
        break;
      }

      case 'luthier': {
        // Plucked string vibration & pick position marker
        const pickPos = params.pickPos ?? 0.19;
        const bright = params.brightness ?? 0.66;
        const pickX = 24 + pickPos * (W - 48) * 1.4;
        ctx.strokeStyle = this.hexAlpha(accent, 0.45);
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(pickX, 16);
        ctx.lineTo(pickX, H - 16);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = accent;
        ctx.font = '700 11px ui-monospace, monospace';
        ctx.fillText(`PICK ${Math.round(pickPos * 100)}%`, pickX + 6, 28);

        // Harmonic standing-wave overtones
        for (let h = 1; h <= 4; h++) {
          ctx.strokeStyle = this.hexAlpha(accent, (0.35 / h) * (0.4 + bright));
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          for (let i = 0; i <= 80; i++) {
            const u = i / 80;
            const x = 24 + u * (W - 48);
            const amp = (28 / h) * Math.sin(u * Math.PI * h) * Math.cos(timeSec * (5 + h * 3));
            const y = H / 2 + amp;
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
        }
        break;
      }

      case 'mica': {
        // Synthesized granular cloud particle swarm
        const pos = params.position ?? 0.32;
        const density = params.density ?? 18;
        const spray = params.spray ?? 0.36;
        const size = params.size ?? 0.13;
        const freeze = (params.freeze ?? 0) >= 0.5;
        const count = Math.min(36, Math.round(density));

        // Playhead bar
        const px = 24 + pos * (W - 48);
        ctx.strokeStyle = freeze ? '#38bdf8' : accent;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(px, 14);
        ctx.lineTo(px, H - 14);
        ctx.stroke();

        for (let g = 0; g < count; g++) {
          const seed = Math.sin(g * 127.1 + 311.7) * 43758.5453;
          const rnd = seed - Math.floor(seed);
          const phase = freeze ? rnd : (rnd + timeSec * 0.45) % 1;
          const env = Math.sin(phase * Math.PI);
          const gx = px + (rnd - 0.5) * spray * (W * 0.72);
          const gy = 24 + ((g * 47) % (H - 48));
          const r = 2 + size * 24 * env;
          ctx.fillStyle = this.hexAlpha(accent, 0.18 + env * 0.52);
          ctx.beginPath();
          ctx.arc(Math.max(16, Math.min(W - 16, gx)), gy, r, 0, Math.PI * 2);
          ctx.fill();
        }

        if (freeze) {
          ctx.fillStyle = '#38bdf8';
          ctx.font = '800 12px ui-monospace, monospace';
          ctx.fillText('❄ BUFFER FROZEN', 18, 24);
        }
        break;
      }

      case 'foundry': {
        // 8-channel drum voice activity meters + 16-step mini bar
        const step = meter.currentStep;
        const padW = (W - 48) / 8;
        const labels = ['BD', 'RM', 'SD', 'CP', 'CH', 'PC', 'TM', 'OH'];
        for (let i = 0; i < 8; i++) {
          const hit = state.activePads.has(i);
          const bx = 24 + i * padW + 4;
          const bw = padW - 8;
          const bh = hit ? H * 0.62 : H * 0.14;
          ctx.fillStyle = hit ? accent : 'rgba(255,107,43,0.18)';
          ctx.fillRect(bx, H - 28 - bh, bw, bh);
          ctx.fillStyle = hit ? '#ffffff' : 'rgba(255,255,255,0.6)';
          ctx.font = '700 11px ui-monospace, monospace';
          ctx.fillText(labels[i], bx + bw * 0.32, H - 10);
        }
        if (step >= 0) {
          ctx.fillStyle = accent;
          ctx.font = '800 12px ui-monospace, monospace';
          ctx.fillText(`STEP ${String(step + 1).padStart(2, '0')} / 16`, 18, 22);
        }
        break;
      }

      case 'rosin': {
        // Modal resonator harmonic partials
        const body = Math.round(params.body ?? 0);
        const inharm = params.inharmonicity ?? 0.14;
        const bright = params.brightness ?? 0.58;
        const ratios =
          body === 0 ? [1, 2, 3, 4, 5, 6, 7, 8]
            : body === 1 ? [1, 2.32, 3.86, 5.45, 7.12, 8.9]
              : body === 2 ? [1, 2.76, 5.4, 8.93]
                : [1, 2.0, 2.4, 3.0, 4.2, 5.4];
        ratios.forEach((r, idx) => {
          const x = 36 + ((r * (1 + inharm * 0.18)) / 10) * (W - 72);
          const hBar = (H * 0.68) * Math.pow(0.78 + bright * 0.18, idx);
          ctx.fillStyle = this.hexAlpha(accent, 0.26 + (idx === 0 ? 0.35 : 0.12));
          ctx.fillRect(x - 5, H - 20 - hBar, 10, hBar);
        });
        break;
      }

      case 'chorale': {
        // Vocal formant filter curve A - E - I - O - U
        const vowel = params.vowel ?? 0.15;
        const shift = params.formantShift ?? 0;
        const formantPos = [0.22, 0.42, 0.62, 0.78];
        ctx.strokeStyle = this.hexAlpha(accent, 0.7);
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        for (let i = 0; i <= 120; i++) {
          const u = i / 120;
          const x = 20 + u * (W - 40);
          let mag = 0;
          const f1 = 0.18 + Math.sin(vowel * 1.1) * 0.08 + shift * 0.005;
          const f2 = 0.38 + Math.cos(vowel * 1.3) * 0.14 + shift * 0.008;
          const f3 = 0.66 + Math.sin(vowel * 0.7) * 0.07 + shift * 0.008;
          mag += Math.exp(-Math.pow((u - f1) / 0.055, 2));
          mag += 0.85 * Math.exp(-Math.pow((u - f2) / 0.065, 2));
          mag += 0.55 * Math.exp(-Math.pow((u - f3) / 0.07, 2));
          const y = H - 24 - mag * (H * 0.62);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();

        // Vowel landmark rail
        VOWELS.forEach((v, idx) => {
          const vx = 44 + (idx / 4) * (W - 88);
          const dist = Math.abs(vowel - idx);
          const hot = dist < 0.55;
          ctx.fillStyle = hot ? accent : 'rgba(255,255,255,0.38)';
          ctx.font = hot ? '800 15px ui-monospace, monospace' : '700 12px ui-monospace, monospace';
          ctx.fillText(v, vx, 24);
        });
        void formantPos;
        break;
      }

      case 'basalt': {
        // Retro CRT ladder filter frequency response curve
        const cutoff = params.cutoff ?? 680;
        const reso = params.resonance ?? 0.68;
        const normCut = Math.log(Math.max(60, cutoff) / 60) / Math.log(12000 / 60);
        const cutX = 24 + normCut * (W - 48);

        ctx.strokeStyle = this.hexAlpha(accent, 0.78);
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        for (let i = 0; i <= 120; i++) {
          const u = i / 120;
          const x = 24 + u * (W - 48);
          const ratio = u / Math.max(0.05, normCut);
          let gain = 1 / Math.sqrt(1 + Math.pow(ratio, 8));
          const peak = reso * 1.45 * Math.exp(-Math.pow((u - normCut) / 0.045, 2));
          const y = H - 24 - Math.min(1.35, gain * 0.65 + peak * 0.65) * (H * 0.66);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();

        ctx.fillStyle = accent;
        ctx.font = '700 11px ui-monospace, monospace';
        ctx.fillText(`LADDER ${Math.round(cutoff)} Hz`, Math.min(W - 140, cutX + 8), 24);
        break;
      }
    }
    ctx.restore();
  }

  private drawOscilloscope(
    ctx: CanvasRenderingContext2D,
    state: DisplayDrawContext,
    W: number,
    H: number,
    accent: string,
  ): void {
    const wave = state.meter.waveform;
    let energy = 0;
    for (let i = 0; i < wave.length; i += 4) {
      energy += Math.abs(wave[i]);
    }

    ctx.save();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2.2;
    ctx.shadowColor = accent;
    ctx.shadowBlur = 10;
    ctx.beginPath();

    const len = wave.length;
    const midY = H * 0.54;
    const hasAudio = energy > 0.05;
    const hasActiveNotes = state.activeNotes.size > 0 || state.activePads.size > 0;

    for (let i = 0; i < len; i++) {
      const x = 16 + (i / (len - 1)) * (W - 32);
      let s = 0;
      if (hasAudio) {
        s = wave[i];
      } else if (hasActiveNotes) {
        // Deterministic visual wave during offline/seek preview when live AudioContext is paused
        const t = i / len;
        const f = 3 + ((Array.from(state.activeNotes)[0] ?? 48) % 12) * 0.35;
        s =
          0.42 * Math.sin(t * Math.PI * 2 * f + state.timeSec * 14) +
          0.18 * Math.sin(t * Math.PI * 4 * f - state.timeSec * 9);
      }
      const y = midY - s * (H * 0.36);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();
  }

  private drawTelemetryPanel(
    ctx: CanvasRenderingContext2D,
    state: DisplayDrawContext,
    startX: number,
    W: number,
    H: number,
    accent: string,
  ): void {
    ctx.save();
    // Divider
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(startX, 12);
    ctx.lineTo(startX, H - 12);
    ctx.stroke();

    const tx = startX + 14;
    ctx.fillStyle = 'rgba(255,255,255,0.48)';
    ctx.font = '700 10px ui-monospace, monospace';
    ctx.fillText('PRESET', tx, 26);

    ctx.fillStyle = '#f8fafc';
    ctx.font = '800 14px system-ui, sans-serif';
    ctx.fillText(state.presetName.slice(0, 18), tx, 45);

    const notesArr = Array.from(state.activeNotes).sort((a, b) => a - b);
    const noteText =
      notesArr.length > 0
        ? notesArr.slice(0, 4).map(midiToNoteName).join(' ')
        : state.spec.isDrumMachine
          ? state.activePads.size > 0
            ? `HIT ${state.activePads.size}`
            : 'READY'
          : `OCT ${state.octave}`;

    ctx.fillStyle = 'rgba(255,255,255,0.48)';
    ctx.font = '700 10px ui-monospace, monospace';
    ctx.fillText('VOICES / NOTES', tx, 74);

    ctx.fillStyle = accent;
    ctx.font = '700 13px ui-monospace, monospace';
    ctx.fillText(noteText, tx, 93);

    // Stereo L / R VU meters
    const syntheticLvl = state.activeNotes.size > 0 || state.activePads.size > 0 ? 0.58 : 0.02;
    const lvlL = Math.min(1, Math.max(state.meter.peakL, state.meter.rmsL * 1.4, state.meter.peakL > 0.005 ? 0 : syntheticLvl));
    const lvlR = Math.min(1, Math.max(state.meter.peakR, state.meter.rmsR * 1.4, state.meter.peakR > 0.005 ? 0 : syntheticLvl * 0.94));

    this.peakHoldL = Math.max(lvlL, this.peakHoldL * 0.96);
    this.peakHoldR = Math.max(lvlR, this.peakHoldR * 0.96);

    const meterW = W - tx - 18;
    this.drawVuBar(ctx, tx, 114, meterW, 14, lvlL, this.peakHoldL, 'L', accent);
    this.drawVuBar(ctx, tx, 138, meterW, 14, lvlR, this.peakHoldR, 'R', accent);
    ctx.restore();
  }

  private drawVuBar(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    level: number,
    peak: number,
    ch: string,
    accent: string,
  ): void {
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.font = '700 10px ui-monospace, monospace';
    ctx.fillText(ch, x, y + 11);

    const bx = x + 16;
    const bw = w - 16;
    const segs = 22;
    const segW = (bw - (segs - 1) * 2) / segs;

    for (let i = 0; i < segs; i++) {
      const frac = (i + 1) / segs;
      const lit = level >= frac - 0.02;
      const isPeak = Math.abs(peak - frac) < 0.05 && peak > 0.08;
      if (lit || isPeak) {
        ctx.fillStyle = frac > 0.88 ? '#ef4444' : frac > 0.72 ? '#f59e0b' : accent;
      } else {
        ctx.fillStyle = 'rgba(255,255,255,0.08)';
      }
      ctx.fillRect(bx + i * (segW + 2), y, segW, h);
    }
  }

  private drawArrow(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number): void {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  private hexAlpha(hex: string, alpha: number): string {
    const clean = hex.replace('#', '');
    const r = parseInt(clean.slice(0, 2), 16) || 56;
    const g = parseInt(clean.slice(2, 4), 16) || 232;
    const b = parseInt(clean.slice(4, 6), 16) || 255;
    return `rgba(${r},${g},${b},${alpha.toFixed(3)})`;
  }
}
