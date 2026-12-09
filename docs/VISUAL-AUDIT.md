# NBT VST PACK — Visual Audit (`docs/VISUAL-AUDIT.md`)

**Auditor**: `lead` (thread C)  
**Date**: 2026-12-09  
**Audit Verdict**: **PASS — 100% Nano Banana Maximum Compliant (`placeholder: 0`, `0` procedural/CSS-gradient stand-ins)**

---

## Executive Summary

| Category | Count | Source | Notes |
|---|---:|---|---|
| **Hardware Faceplates** (8 instruments) | 8 | **NB3** | Full 1920×1080 orthographic front panels with baked logos, subtitles, engraved section titles, bezels, screws, and distinct materials |
| **Gallery Rack Card Thumbnails** | 8 | **NB3** | 640×360 downscaled directly from each instrument's NB3 faceplate |
| **Pack Gallery Backdrop & End Card** | 2 | **NB3** | 1920×1080 walnut studio rack backdrop + flat-lay hardware collage end-card poster |
| **Material-Matched Rotary Knobs** | 8 | **NB3** | 256×256 chroma-keyed PNGs (`[255,0,255]`) — unique cap material per instrument |
| **Dial Scale Tick Rings** | 2 | **NB3** | 256×256 chroma-keyed PNGs (`[0,255,0]`) — light & dark engraved tick arcs |
| **Vertical Slider Track & Fader Cap** | 2 | **NB3** | Chroma-keyed PNGs (`[255,0,255]`) from NB3 slider kit |
| **Hardware Toggle Switches** | 2 | **NB3** | Chroma-keyed PNGs (`[255,0,255]`) — off & on toggle positions |
| **Drum & Sequencer Pads (3 states)** | 3 | **NB3** | Chroma-keyed PNGs (`[255,0,255]`) — off, lit/programmed, active/struck |
| **Piano Keyboard Keysets (2 themes × 4 sprites)** | 8 | **NB3** | Chroma-keyed PNGs (`[255,0,255]`) — Classic Ivory/Ebony & Dark Metallic/Obsidian (white/black, up/down) |
| **Total Static / Hardware Visual Assets** | **43** | **NB3 (100%)** | Generated from 25 raw NB3 images in `art/raw/` -> `art/processed/` (`placeholder: 0`) |
| **Live Data / Control Behaviour Overlays** | **4** | **code** | Strictly real-time data & interactive states (live canvas oscilloscope/telemetry/VU meters, knob value arc, slider fill line, key/pad/LED glow & utility chrome) |
| **Placeholders Remaining** | **0** | — | Verified `art/manifest.json`: `"quotaStatus": "complete_all_nb3"`, `"placeholder": 0` |

Codebase check across `src/ui/**`:
- Zero `linear-gradient` / `radial-gradient` / `conic-gradient` background art anywhere in `src/ui/ui.css` or `src/ui/components/**`.
- Zero WebGL/procedural shader backgrounds.
- All 10 rendered views (`00-gallery` through `09-endcard`) visually verified at 1920×1080 in headless Chromium (`scripts/qa-shots/*.png`) with 0 broken images, clean chroma-key edges, and aligned bezels/controls/keyboards.

---

## Complete Visual Inventory (Every Asset & UI Element)

### A. NB3 Image Assets (`art/manifest.json` — 43 processed assets from 25 NB3 raw generations)

| # | Asset ID | Category | Instrument | Source | Placeholder | Dimensions | Processed File | Raw NB3 Source | Chroma Key |
|---:|---|---|---|---|---|---:|---|---|---|
| 1 | `faceplate-orbital` | faceplate | orbital | **NB3** | `false` | 1920×1080 | `art/processed/faceplates/orbital.jpg` | `art/raw/faceplate-orbital.jpg` | — |
| 2 | `card-orbital` | gallery-card | orbital | **NB3** | `false` | 640×360 | `art/processed/cards/orbital.jpg` | `art/raw/faceplate-orbital.jpg` | — |
| 3 | `faceplate-kiln` | faceplate | kiln | **NB3** | `false` | 1920×1080 | `art/processed/faceplates/kiln.jpg` | `art/raw/faceplate-kiln.jpg` | — |
| 4 | `card-kiln` | gallery-card | kiln | **NB3** | `false` | 640×360 | `art/processed/cards/kiln.jpg` | `art/raw/faceplate-kiln.jpg` | — |
| 5 | `faceplate-luthier` | faceplate | luthier | **NB3** | `false` | 1920×1080 | `art/processed/faceplates/luthier.jpg` | `art/raw/faceplate-luthier.jpg` | — |
| 6 | `card-luthier` | gallery-card | luthier | **NB3** | `false` | 640×360 | `art/processed/cards/luthier.jpg` | `art/raw/faceplate-luthier.jpg` | — |
| 7 | `faceplate-mica` | faceplate | mica | **NB3** | `false` | 1920×1080 | `art/processed/faceplates/mica.jpg` | `art/raw/faceplate-mica.jpg` | — |
| 8 | `card-mica` | gallery-card | mica | **NB3** | `false` | 640×360 | `art/processed/cards/mica.jpg` | `art/raw/faceplate-mica.jpg` | — |
| 9 | `faceplate-foundry` | faceplate | foundry | **NB3** | `false` | 1920×1080 | `art/processed/faceplates/foundry.jpg` | `art/raw/faceplate-foundry.jpg` | — |
| 10 | `card-foundry` | gallery-card | foundry | **NB3** | `false` | 640×360 | `art/processed/cards/foundry.jpg` | `art/raw/faceplate-foundry.jpg` | — |
| 11 | `faceplate-rosin` | faceplate | rosin | **NB3** | `false` | 1920×1080 | `art/processed/faceplates/rosin.jpg` | `art/raw/faceplate-rosin.jpg` | — |
| 12 | `card-rosin` | gallery-card | rosin | **NB3** | `false` | 640×360 | `art/processed/cards/rosin.jpg` | `art/raw/faceplate-rosin.jpg` | — |
| 13 | `faceplate-chorale` | faceplate | chorale | **NB3** | `false` | 1920×1080 | `art/processed/faceplates/chorale.jpg` | `art/raw/faceplate-chorale.jpg` | — |
| 14 | `card-chorale` | gallery-card | chorale | **NB3** | `false` | 640×360 | `art/processed/cards/chorale.jpg` | `art/raw/faceplate-chorale.jpg` | — |
| 15 | `faceplate-basalt` | faceplate | basalt | **NB3** | `false` | 1920×1080 | `art/processed/faceplates/basalt.jpg` | `art/raw/faceplate-basalt.jpg` | — |
| 16 | `card-basalt` | gallery-card | basalt | **NB3** | `false` | 640×360 | `art/processed/cards/basalt.jpg` | `art/raw/faceplate-basalt.jpg` | — |
| 17 | `knob-orbital` | knob | orbital | **NB3** | `false` | 256×256 | `art/processed/knobs/orbital.png` | `art/raw/knob-orbital.jpg` | `[255,0,255]` |
| 18 | `knob-kiln` | knob | kiln | **NB3** | `false` | 256×256 | `art/processed/knobs/kiln.png` | `art/raw/knob-kiln.jpg` | `[255,0,255]` |
| 19 | `knob-luthier` | knob | luthier | **NB3** | `false` | 256×256 | `art/processed/knobs/luthier.png` | `art/raw/knob-luthier.jpg` | `[255,0,255]` |
| 20 | `knob-mica` | knob | mica | **NB3** | `false` | 256×256 | `art/processed/knobs/mica.png` | `art/raw/knob-mica.jpg` | `[255,0,255]` |
| 21 | `knob-foundry` | knob | foundry | **NB3** | `false` | 256×256 | `art/processed/knobs/foundry.png` | `art/raw/knob-foundry.jpg` | `[255,0,255]` |
| 22 | `knob-rosin` | knob | rosin | **NB3** | `false` | 256×256 | `art/processed/knobs/rosin.png` | `art/raw/knob-rosin.jpg` | `[255,0,255]` |
| 23 | `knob-chorale` | knob | chorale | **NB3** | `false` | 256×256 | `art/processed/knobs/chorale.png` | `art/raw/knob-chorale.jpg` | `[255,0,255]` |
| 24 | `knob-basalt` | knob | basalt | **NB3** | `false` | 256×256 | `art/processed/knobs/basalt.png` | `art/raw/knob-basalt.jpg` | `[255,0,255]` |
| 25 | `dial-ring-light` | dial | shared | **NB3** | `false` | 256×256 | `art/processed/controls/dial-ring-light.png` | `art/raw/dial-ring-light.jpg` | `[0,255,0]` |
| 26 | `dial-ring-dark` | dial | shared | **NB3** | `false` | 256×256 | `art/processed/controls/dial-ring-dark.png` | `art/raw/dial-ring-dark.jpg` | `[0,255,0]` |
| 27 | `slider-track` | slider | shared | **NB3** | `false` | 96×280 | `art/processed/controls/slider-track.png` | `art/raw/slider-kit.jpg` | `[255,0,255]` |
| 28 | `slider-cap` | slider | shared | **NB3** | `false` | 96×144 | `art/processed/controls/slider-cap.png` | `art/raw/slider-kit.jpg` | `[255,0,255]` |
| 29 | `switch-off` | switch | shared | **NB3** | `false` | 160×160 | `art/processed/controls/switch-off.png` | `art/raw/switch-kit.jpg` | `[255,0,255]` |
| 30 | `switch-on` | switch | shared | **NB3** | `false` | 160×160 | `art/processed/controls/switch-on.png` | `art/raw/switch-kit.jpg` | `[255,0,255]` |
| 31 | `pad-off` | pad | foundry | **NB3** | `false` | 160×160 | `art/processed/controls/pad-off.png` | `art/raw/pad-kit.jpg` | `[255,0,255]` |
| 32 | `pad-on` | pad | foundry | **NB3** | `false` | 160×160 | `art/processed/controls/pad-on.png` | `art/raw/pad-kit.jpg` | `[255,0,255]` |
| 33 | `pad-active` | pad | foundry | **NB3** | `false` | 160×160 | `art/processed/controls/pad-active.png` | `art/raw/pad-kit.jpg` | `[255,0,255]` |
| 34 | `key-classic-white` | keyboard | shared | **NB3** | `false` | 84×240 | `art/processed/keys/classic-white.png` | `art/raw/keys-classic.jpg` | `[255,0,255]` |
| 35 | `key-classic-white-down` | keyboard | shared | **NB3** | `false` | 84×240 | `art/processed/keys/classic-white-down.png` | `art/raw/keys-classic.jpg` | `[255,0,255]` |
| 36 | `key-classic-black` | keyboard | shared | **NB3** | `false` | 56×160 | `art/processed/keys/classic-black.png` | `art/raw/keys-classic.jpg` | `[255,0,255]` |
| 37 | `key-classic-black-down` | keyboard | shared | **NB3** | `false` | 56×160 | `art/processed/keys/classic-black-down.png` | `art/raw/keys-classic.jpg` | `[255,0,255]` |
| 38 | `key-dark-white` | keyboard | shared | **NB3** | `false` | 84×240 | `art/processed/keys/dark-white.png` | `art/raw/keys-dark.jpg` | `[255,0,255]` |
| 39 | `key-dark-white-down` | keyboard | shared | **NB3** | `false` | 84×240 | `art/processed/keys/dark-white-down.png` | `art/raw/keys-dark.jpg` | `[255,0,255]` |
| 40 | `key-dark-black` | keyboard | shared | **NB3** | `false` | 56×160 | `art/processed/keys/dark-black.png` | `art/raw/keys-dark.jpg` | `[255,0,255]` |
| 41 | `key-dark-black-down` | keyboard | shared | **NB3** | `false` | 56×160 | `art/processed/keys/dark-black-down.png` | `art/raw/keys-dark.jpg` | `[255,0,255]` |
| 42 | `gallery-backdrop` | gallery | pack | **NB3** | `false` | 1920×1080 | `art/processed/pack/gallery-backdrop.jpg` | `art/raw/gallery-backdrop.jpg` | — |
| 43 | `end-card` | endcard | pack | **NB3** | `false` | 1920×1080 | `art/processed/pack/end-card.jpg` | `art/raw/end-card.jpg` | — |

### B. Code-Drawn Visuals (Strictly Live Data & Control States Only)

| Element | File | Source | Purpose & Compliance Justification |
|---|---|---|---|
| Live OLED Oscilloscope, Engine Telemetry & Stereo VU Meters | `src/ui/components/DisplayCanvas.ts` | **code** (`<canvas>`) | Draws 60 fps real-time audio waveforms, engine-specific curves (wavetable ribbon, 4-op FM routing, string harmonics, granular cloud, drum bars, modal peaks, vocal formant A-E-I-O-U curve, ladder filter resonance), active note/preset readout, and stereo L/R VU meters strictly inside each NB3 recessed display bezel. |
| Rotary Knob Live LED Arc & Rotation | `src/ui/components/Knob.ts` | **code** (2px SVG `<circle>` + CSS `rotate()`) | Rotates the NB3 knob sprite `-135°..+135°` and lights a thin live value-ring indicator LED around the NB3 dial scale. |
| Slider Live Level Fill | `src/ui/components/Slider.ts` | **code** (CSS line) | Translates the NB3 fader cap sprite and lights a thin 3px level indicator inside the NB3 track slot. |
| Interactive State Glows & Utility Chrome | `src/ui/ui.css`, `Keyboard.ts`, `DrumRack.ts`, `InstrumentView.ts` | **code** (CSS/DOM) | Active key-press glow, drum/sequencer step LED highlight, BASALT 16-step playhead LEDs, MIDI activity LED, drag tooltip readout, and interactive top utility bar (`RACK` / preset selector / MIDI status — automatically hidden in `/?demo=1` capture mode so the demo shows pure hardware skins). |

---

## Visual Inspection Findings (1920×1080 Headless Chromium)

All 10 views captured in `scripts/qa-shots/` were visually inspected:
- **Gallery (`00-gallery.png`)**: All 8 distinct hardware materials clearly legible inside the NB3 studio walnut rack frame; zero broken images.
- **ORBITAL (`01-orbital.png`)**: Brushed titanium faceplate, cyan LED arcs, machined knobs, brushed metallic keys, and wavetable scope align cleanly inside bezels.
- **KILN (`02-kiln.png`)**: Glazed ceramic stoneware, hammered brass nameplate, copper knobs, ivory keys, and 4-op FM routing scope align cleanly.
- **LUTHIER (`03-luthier.png`)**: Bookmatched dark walnut + satin brass deck, walnut-and-brass knobs, and vibrating string scope align cleanly.
- **MICA (`04-mica.png`)**: Frosted dichroic glass, brushed silver knobs, chrome toggle switch, and violet granular particle cloud align cleanly.
- **FOUNDRY (`05-foundry.png`)**: Cast raw concrete, orange-accented knobs, toggle switch, 8 illuminated drum pads (`BD`–`OH`), and 16-step sequencer strip align cleanly.
- **ROSIN (`06-rosin.png`)**: Burgundy urushi lacquer, gold-leaf inlays, amber knobs, and 8-mode resonator display align cleanly.
- **CHORALE (`07-chorale.png`)**: Vintage cream bakelite, gilded brass plaque, fluted crimson/brass knobs, and A-E-I-O-U formant curve align cleanly.
- **BASALT (`08-basalt.png`)**: Matte black basalt, acid phosphor green accents, 16-step acid LED strip, and 303 resonant ladder display align cleanly.
- **End Card (`09-endcard.png`)**: Studio hardware flat-lay collage with centered sculpted metallic `NBT VST PACK` title cleanly fills 1920×1080.

No assets require regeneration. Cleared for final demo recording.
