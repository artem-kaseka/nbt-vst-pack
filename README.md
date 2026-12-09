# NBT VST PACK

Eight original browser-native synthesizer & drum-machine instruments in a single Vite + TypeScript web app. Every sound is synthesized in real time by zero-sample **AudioWorklet** DSP engines; every hardware faceplate, rotary knob, fader, switch, drum pad, piano keyset, rack backdrop, and end-card skin was painted by **Nano Banana 3**.

**Live Demo (GitHub Pages)**: https://artem-kaseka.github.io/nbt-vst-pack/

## Instruments
1. **ORBITAL** — 8-voice morphing wavetable synthesizer (5-voice unison, position LFO, ZDF SVF, FDN space) · *Anodized Titanium & Cyan Phosphor*
2. **KILN** — 8-voice 4-operator FM synthesizer (6 algorithms, feedback, chorus, space) · *Glazed Ceramic Enamel & Hammered Brass*
3. **LUTHIER** — 8-voice physical-model plucked string (fractional-delay waveguide + 4-mode walnut body resonator) · *Bookmatched Walnut & Aged Brass*
4. **MICA** — 6-voice / 48-grain stereo granular cloud synth over 4 mathematically synthesized internal buffers · *Frosted Dichroic Glass & Silver*
5. **FOUNDRY** — 8-voice synthesized drum machine with live-editable 16-step sequencer, swing & forge drive · *Cast Raw Concrete & Safety Orange*
6. **ROSIN** — 6-voice bowed/modal synthesizer (Helmholtz bow-friction exciter + 8-mode Cello/Glass/Bar/Bell bank) · *Burgundy Urushi Lacquer & Gold Leaf*
7. **CHORALE** — 8-voice vocal formant synth (glottal source + 5-formant A–E–I–O–U morphing bank & choir spread) · *Vintage Cream Bakelite & Gilded Brass*
8. **BASALT** — Monophonic acid bass synth (PolyBLEP saw/square + sub, 2×-oversampled 4-pole ladder filter, glide, accent, 16-step pattern) · *Matte Black Basalt & Acid CRT*

## Controls & Features
- **Computer Keyboard**: `A–;` piano layout, `Z`/`X` octave shift, `C`/`V` velocity, `1–8` quick-switch instruments, `Space` toggle sequencer, `Esc` gallery/panic
- **Mouse / Touch**: Vertical knob/fader drag (`Shift` = fine, double-click = reset), on-screen piano glissando, FOUNDRY drum pads & 16-step grid
- **Web MIDI**: Plug-and-play Note On/Off, Velocity, 14-bit Pitch Bend, Mod Wheel (CC1), Sustain Pedal (CC64)
- **Presets**: 32 built-in presets (4 per instrument)
- **Deterministic Demo & Offline WAV**: `/?demo=1` (`window.__demo.seek(t)`) and `/?demo=1&render=audio` (`OfflineAudioContext` running the same AudioWorklets)

## Local Development
```bash
npm install
npm run dev
# Opens on http://127.0.0.1:5312
```
