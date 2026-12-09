// NBT VST PACK — Canonical NB3 Art Catalog & Processing Spec
// Owned by worker-ui. Single source of truth for all NB3 prompts, raw inputs, and processed outputs.

export const INSTRUMENTS = [
  {
    id: 'orbital',
    name: 'ORBITAL',
    subtitle: 'MORPHING WAVETABLE SYNTHESIZER',
    material: 'Anodized Titanium & Cyan Phosphor',
    accent: '#38e8ff',
    bgHint: '#1b222c',
    dialStyle: 'light',
    keyStyle: 'dark',
    sections: ['OSC', 'FILTER', 'ENV', 'SPACE'],
  },
  {
    id: 'kiln',
    name: 'KILN',
    subtitle: '4-OPERATOR FM SYNTHESIZER',
    material: 'Glazed Ceramic Enamel & Brushed Brass',
    accent: '#f59e42',
    bgHint: '#dfd6c7',
    dialStyle: 'dark',
    keyStyle: 'classic',
    sections: ['FM', 'TONE', 'ENV', 'SPACE'],
  },
  {
    id: 'luthier',
    name: 'LUTHIER',
    subtitle: 'PHYSICAL-MODEL PLUCKED STRING',
    material: 'Bookmatched Walnut & Aged Brass',
    accent: '#d99b52',
    bgHint: '#3b2517',
    dialStyle: 'light',
    keyStyle: 'classic',
    sections: ['STRING', 'BODY', 'SPACE'],
  },
  {
    id: 'mica',
    name: 'MICA',
    subtitle: 'SYNTHESIZED GRANULAR CLOUD ENGINE',
    material: 'Frosted Dichroic Glass & Silver',
    accent: '#b794ff',
    bgHint: '#ced7e4',
    dialStyle: 'dark',
    keyStyle: 'dark',
    sections: ['BUFFER', 'GRAIN', 'TONE', 'SPACE'],
  },
  {
    id: 'foundry',
    name: 'FOUNDRY',
    subtitle: 'ANALOG-SYNTHESIZED DRUM MACHINE',
    material: 'Cast Iron, Raw Concrete & Amber LEDs',
    accent: '#ff6b2b',
    bgHint: '#414448',
    dialStyle: 'light',
    keyStyle: 'none',
    sections: ['SEQ', 'VOICE', 'MASTER'],
  },
  {
    id: 'rosin',
    name: 'ROSIN',
    subtitle: 'BOWED & MODAL RESONATOR SYNTH',
    material: 'Dark Amber Rosin Lacquer & Ebony',
    accent: '#e8a838',
    bgHint: '#3b1510',
    dialStyle: 'light',
    keyStyle: 'classic',
    sections: ['BOW', 'MODAL', 'ENV', 'SPACE'],
  },
  {
    id: 'chorale',
    name: 'CHORALE',
    subtitle: 'VOCAL FORMANT CHOIR SYNTHESIZER',
    material: 'Vintage Cream Bakelite & Gilded Brass',
    accent: '#e85d75',
    bgHint: '#e5dcc8',
    dialStyle: 'dark',
    keyStyle: 'classic',
    sections: ['FORMANT', 'VOICE', 'ENV', 'SPACE'],
  },
  {
    id: 'basalt',
    name: 'BASALT',
    subtitle: 'MONOPHONIC ACID & LADDER BASS',
    material: 'Matte Black Basalt & Acid Phosphor CRT',
    accent: '#76ff3a',
    bgHint: '#161a18',
    dialStyle: 'light',
    keyStyle: 'dark',
    sections: ['OSC', 'FILTER', 'SEQ', 'MASTER'],
  },
];

const ORTHO_PREFIX =
  'Photorealistic 16:9 widescreen flat orthographic straight-on front-panel view (strictly 90-degree flat lay, zero perspective tilt, zero 3D angle, filling the entire 16:9 frame edge-to-edge like a real VST plugin hardware UI skin).';

const LAYOUT_TEMPLATE = (name, subtitle, sections, bottomDesc) => `
Strict VST front-panel layout:
- Top header band (top 22% of height):
  - Top-left (x 3% to 35%): Sculpted engraved hardware nameplate reading "${name}" in bold custom industrial typography with tiny sub-label "${subtitle}" and small "NBT" pack emblem.
  - Top-center-right (x 38% to 96%, y 4% to 21%): Recessed dark obsidian glass display bezel with completely empty pitch-black interior screen (no graphics inside the screen, ready for live digital oscilloscope overlay).
- Middle control zone (y 25% to 73%): ${sections.length} clean side-by-side framed modular sections divided by fine engraved hairlines with crisp uppercase section titles baked at the top of each section: ${sections.map((s) => `"${s}"`).join(', ')}. CRITICAL: Leave the interior of every section completely open flat material surface with NO knobs, NO sliders, NO buttons, and NO dials drawn inside so real interactive controls can be mounted cleanly.
- Bottom well (y 76% to 97%): ${bottomDesc}
- Four tiny recessed corner mounting screws, subtle chamfered outer chassis frame, even soft diffused overhead studio lighting with crisp micro-textures.`;

export const RAW_NB3_SOURCES = [
  // --- 8 INSTRUMENT FACEPLATES ---
  {
    id: 'faceplate-orbital',
    category: 'faceplate',
    instrument: 'orbital',
    rawFile: 'art/raw/faceplate-orbital.jpg',
    outputs: [
      { id: 'faceplate-orbital', file: 'art/processed/faceplates/orbital.jpg', width: 1920, height: 1080, mode: 'cover-jpg' },
      { id: 'card-orbital', file: 'art/processed/cards/orbital.jpg', width: 640, height: 360, mode: 'cover-jpg' },
    ],
    prompt: `${ORTHO_PREFIX} Hardware faceplate for "ORBITAL" morphing wavetable synthesizer. Material: brushed dark anodized titanium aluminium (#1B2028 to #2A313C), laser-etched silver-white markings, subtle cyan phosphor (#38E8FF) hairline accents. ${LAYOUT_TEMPLATE('ORBITAL', 'MORPHING WAVETABLE SYNTHESIZER', ['OSC', 'FILTER', 'ENV', 'SPACE'], 'A sleek recessed dark anodized titanium keyboard mounting bay running across the bottom, empty dark interior ready for piano keys.')}`,
  },
  {
    id: 'faceplate-kiln',
    category: 'faceplate',
    instrument: 'kiln',
    rawFile: 'art/raw/faceplate-kiln.jpg',
    outputs: [
      { id: 'faceplate-kiln', file: 'art/processed/faceplates/kiln.jpg', width: 1920, height: 1080, mode: 'cover-jpg' },
      { id: 'card-kiln', file: 'art/processed/cards/kiln.jpg', width: 640, height: 360, mode: 'cover-jpg' },
    ],
    prompt: `${ORTHO_PREFIX} Hardware faceplate for "KILN" 4-operator FM synthesizer. Material: kiln-fired matte warm ivory-bone stoneware ceramic enamel (#E4DACB) with fine speckled mineral glaze, warm brushed brass & copper bezel inlays (#F59E42), crisp dark charcoal-espresso silkscreen typography. ${LAYOUT_TEMPLATE('KILN', '4-OPERATOR FM SYNTHESIZER', ['FM', 'TONE', 'ENV', 'SPACE'], 'A clean recessed warm brass-framed dark keyboard well across the bottom, empty dark interior ready for piano keys.')}`,
  },
  {
    id: 'faceplate-luthier',
    category: 'faceplate',
    instrument: 'luthier',
    rawFile: 'art/raw/faceplate-luthier.jpg',
    outputs: [
      { id: 'faceplate-luthier', file: 'art/processed/faceplates/luthier.jpg', width: 1920, height: 1080, mode: 'cover-jpg' },
      { id: 'card-luthier', file: 'art/processed/cards/luthier.jpg', width: 640, height: 360, mode: 'cover-jpg' },
    ],
    prompt: `${ORTHO_PREFIX} Hardware faceplate for "LUTHIER" physical-model plucked string instrument. Material: bookmatched hand-rubbed dark American walnut hardwood with rich woodgrain flanking an inlaid brushed aged satin brass control deck, fine acid-etched brass borders and warm gold-ivory markings. ${LAYOUT_TEMPLATE('LUTHIER', 'PHYSICAL-MODEL PLUCKED STRING', ['STRING', 'BODY', 'SPACE'], 'A recessed satin-brass and ebony-lined keyboard bay across the bottom, empty dark interior ready for piano keys.')}`,
  },
  {
    id: 'faceplate-mica',
    category: 'faceplate',
    instrument: 'mica',
    rawFile: 'art/raw/faceplate-mica.jpg',
    outputs: [
      { id: 'faceplate-mica', file: 'art/processed/faceplates/mica.jpg', width: 1920, height: 1080, mode: 'cover-jpg' },
      { id: 'card-mica', file: 'art/processed/cards/mica.jpg', width: 640, height: 360, mode: 'cover-jpg' },
    ],
    prompt: `${ORTHO_PREFIX} Hardware faceplate for "MICA" synthesized granular synthesizer. Material: frosted dichroic architectural glass (#D2DCE8) layered over faint brushed silver optical chassis with delicate prismatic violet-cyan (#B794FF) edge refraction and crisp graphite-etched typography. ${LAYOUT_TEMPLATE('MICA', 'SYNTHESIZED GRANULAR CLOUD ENGINE', ['BUFFER', 'GRAIN', 'TONE', 'SPACE'], 'A sleek recessed smoked-glass and silver keyboard trough across the bottom, empty dark interior ready for piano keys.')}`,
  },
  {
    id: 'faceplate-foundry',
    category: 'faceplate',
    instrument: 'foundry',
    rawFile: 'art/raw/faceplate-foundry.jpg',
    outputs: [
      { id: 'faceplate-foundry', file: 'art/processed/faceplates/foundry.jpg', width: 1920, height: 1080, mode: 'cover-jpg' },
      { id: 'card-foundry', file: 'art/processed/cards/foundry.jpg', width: 640, height: 360, mode: 'cover-jpg' },
    ],
    prompt: `${ORTHO_PREFIX} Hardware faceplate for "FOUNDRY" analog-synthesized drum machine and 16-step sequencer. Material: cast iron and raw architectural concrete with subtle micro-pores framed in heavy matte black powder-coated steel, bold stencil-inspired white and amber-orange (#FF6B2B) silkscreen legends. ${LAYOUT_TEMPLATE('FOUNDRY', 'ANALOG-SYNTHESIZED DRUM MACHINE', ['SEQ', 'VOICE', 'MASTER'], 'A heavy recessed matte-black cast-iron drum pad and 16-step sequencer tray running across the bottom, empty dark tray interior ready for 8 trigger pads and 16 illuminated step keys.')}`,
  },
  {
    id: 'faceplate-rosin',
    category: 'faceplate',
    instrument: 'rosin',
    rawFile: 'art/raw/faceplate-rosin.jpg',
    outputs: [
      { id: 'faceplate-rosin', file: 'art/processed/faceplates/rosin.jpg', width: 1920, height: 1080, mode: 'cover-jpg' },
      { id: 'card-rosin', file: 'art/processed/cards/rosin.jpg', width: 640, height: 360, mode: 'cover-jpg' },
    ],
    prompt: `${ORTHO_PREFIX} Hardware faceplate for "ROSIN" bowed and modal resonator synthesizer. Material: deep glossy dark amber-mahogany rosin lacquer (#3B1510) with delicate satin gold-leaf hairline borders (#E8A838), matte ebony side rails, and fine champagne-gold engraved typography. ${LAYOUT_TEMPLATE('ROSIN', 'BOWED & MODAL RESONATOR SYNTH', ['BOW', 'MODAL', 'ENV', 'SPACE'], 'A recessed matte-ebony and gold-trimmed keyboard bay across the bottom, empty dark interior ready for piano keys.')}`,
  },
  {
    id: 'faceplate-chorale',
    category: 'faceplate',
    instrument: 'chorale',
    rawFile: 'art/raw/faceplate-chorale.jpg',
    outputs: [
      { id: 'faceplate-chorale', file: 'art/processed/faceplates/chorale.jpg', width: 1920, height: 1080, mode: 'cover-jpg' },
      { id: 'card-chorale', file: 'art/processed/cards/chorale.jpg', width: 640, height: 360, mode: 'cover-jpg' },
    ],
    prompt: `${ORTHO_PREFIX} Hardware faceplate for "CHORALE" vintage vocal formant choir synthesizer. Material: glossy vintage cream-ivory 1950s laboratory bakelite (#E5DCC8) with warm gilded brass inlaid borders, deep burgundy-rose (#E85D75) and espresso-brown mid-century engraved broadcast typography. ${LAYOUT_TEMPLATE('CHORALE', 'VOCAL FORMANT CHOIR SYNTHESIZER', ['FORMANT', 'VOICE', 'ENV', 'SPACE'], 'A recessed dark walnut and gilded-brass keyboard bay across the bottom, empty dark interior ready for piano keys.')}`,
  },
  {
    id: 'faceplate-basalt',
    category: 'faceplate',
    instrument: 'basalt',
    rawFile: 'art/raw/faceplate-basalt.jpg',
    outputs: [
      { id: 'faceplate-basalt', file: 'art/processed/faceplates/basalt.jpg', width: 1920, height: 1080, mode: 'cover-jpg' },
      { id: 'card-basalt', file: 'art/processed/cards/basalt.jpg', width: 640, height: 360, mode: 'cover-jpg' },
    ],
    prompt: `${ORTHO_PREFIX} Hardware faceplate for "BASALT" monophonic acid and ladder bass synthesizer. Material: textured matte black volcanic basalt charcoal 1980s laboratory CRT enclosure (#161A18), vivid acid phosphor-green (#76FF3A) silkscreen technical markings, curved retro CRT monitor glass bezel in the top-right screen bay. ${LAYOUT_TEMPLATE('BASALT', 'MONOPHONIC ACID & LADDER BASS', ['OSC', 'FILTER', 'SEQ', 'MASTER'], 'A recessed matte-basalt technical bay across the bottom ready for compact acid bass keys and step LEDs, empty dark interior.')}`,
  },

  // --- 8 MATERIAL-MATCHED ROTARY KNOB CAP SPRITES (chroma-key #FF00FF) ---
  {
    id: 'knob-orbital',
    category: 'knob',
    instrument: 'orbital',
    rawFile: 'art/raw/knob-orbital.jpg',
    chromaKey: { color: [255, 0, 255], threshold: 88, feather: 34, circularCrop: 0.46 },
    outputs: [{ id: 'knob-orbital', file: 'art/processed/knobs/orbital.png', width: 256, height: 256, mode: 'chroma-square' }],
    prompt: 'Single isolated circular hardware synthesizer rotary knob photographed strictly flat top-down orthographic view (dead-center, zero perspective), placed on a completely flat uniform bright magenta chroma-key background (#FF00FF, no shadows cast onto the magenta background). Material: precision machined dark anodized titanium with fine knurled outer grip rim, brushed silver chamfered top cap, and a crisp glowing sapphire-blue & white pointer indicator notch pointing straight UP to 12 o\'clock. Clean studio macro product render.',
  },
  {
    id: 'knob-kiln',
    category: 'knob',
    instrument: 'kiln',
    rawFile: 'art/raw/knob-kiln.jpg',
    chromaKey: { color: [255, 0, 255], threshold: 88, feather: 34, circularCrop: 0.46 },
    outputs: [{ id: 'knob-kiln', file: 'art/processed/knobs/kiln.png', width: 256, height: 256, mode: 'chroma-square' }],
    prompt: 'Single isolated circular hardware synthesizer rotary knob photographed strictly flat top-down orthographic view (dead-center, zero perspective), placed on a completely flat uniform bright magenta chroma-key background (#FF00FF, no shadows on the magenta). Material: hammered warm copper skirt with matte glazed dark stoneware ceramic top cap and a crisp inlaid warm ivory indicator line pointing straight UP to 12 o\'clock.',
  },
  {
    id: 'knob-luthier',
    category: 'knob',
    instrument: 'luthier',
    rawFile: 'art/raw/knob-luthier.jpg',
    chromaKey: { color: [255, 0, 255], threshold: 88, feather: 34, circularCrop: 0.46 },
    outputs: [{ id: 'knob-luthier', file: 'art/processed/knobs/luthier.png', width: 256, height: 256, mode: 'chroma-square' }],
    prompt: 'Single isolated circular hardware synthesizer rotary knob photographed strictly flat top-down orthographic view (dead-center, zero perspective), placed on a completely flat uniform bright magenta chroma-key background (#FF00FF, no shadows on the magenta). Material: turned dark walnut wood grip with inlaid aged satin brass center medallion and a crisp dark-etched ivory pointer line pointing straight UP to 12 o\'clock.',
  },
  {
    id: 'knob-mica',
    category: 'knob',
    instrument: 'mica',
    rawFile: 'art/raw/knob-mica.jpg',
    chromaKey: { color: [255, 0, 255], threshold: 88, feather: 34, circularCrop: 0.46 },
    outputs: [{ id: 'knob-mica', file: 'art/processed/knobs/mica.png', width: 256, height: 256, mode: 'chroma-square' }],
    prompt: 'Single isolated circular hardware synthesizer rotary knob photographed strictly flat top-down orthographic view (dead-center, zero perspective), placed on a completely flat uniform bright magenta chroma-key background (#FF00FF, no shadows on the magenta). Material: frosted translucent optical acrylic outer ring over brushed silver aluminium core with a crisp violet-graphite indicator notch pointing straight UP to 12 o\'clock.',
  },
  {
    id: 'knob-foundry',
    category: 'knob',
    instrument: 'foundry',
    rawFile: 'art/raw/knob-foundry.jpg',
    chromaKey: { color: [255, 0, 255], threshold: 88, feather: 34, circularCrop: 0.46 },
    outputs: [{ id: 'knob-foundry', file: 'art/processed/knobs/foundry.png', width: 256, height: 256, mode: 'chroma-square' }],
    prompt: 'Single isolated circular hardware drum machine rotary knob photographed strictly flat top-down orthographic view (dead-center, zero perspective), placed on a completely flat uniform bright magenta chroma-key background (#FF00FF, no shadows on the magenta). Material: heavy matte-black powder-coated knurled steel industrial dial with bold safety-orange (#FF6B1A) painted pointer stripe pointing straight UP to 12 o\'clock.',
  },
  {
    id: 'knob-rosin',
    category: 'knob',
    instrument: 'rosin',
    rawFile: 'art/raw/knob-rosin.jpg',
    chromaKey: { color: [255, 0, 255], threshold: 88, feather: 34, circularCrop: 0.46 },
    outputs: [{ id: 'knob-rosin', file: 'art/processed/knobs/rosin.png', width: 256, height: 256, mode: 'chroma-square' }],
    prompt: 'Single isolated circular hardware synthesizer rotary knob photographed strictly flat top-down orthographic view (dead-center, zero perspective), placed on a completely flat uniform bright magenta chroma-key background (#FF00FF, no shadows on the magenta). Material: polished dark ebony and deep burgundy lacquer fluted cap trimmed with a thin satin gold-leaf ring and crisp gold pointer line pointing straight UP to 12 o\'clock.',
  },
  {
    id: 'knob-chorale',
    category: 'knob',
    instrument: 'chorale',
    rawFile: 'art/raw/knob-chorale.jpg',
    chromaKey: { color: [255, 0, 255], threshold: 88, feather: 34, circularCrop: 0.46 },
    outputs: [{ id: 'knob-chorale', file: 'art/processed/knobs/chorale.png', width: 256, height: 256, mode: 'chroma-square' }],
    prompt: 'Single isolated circular vintage 1950s laboratory rotary knob photographed strictly flat top-down orthographic view (dead-center, zero perspective), placed on a completely flat uniform bright magenta chroma-key background (#FF00FF, no shadows on the magenta). Material: glossy black fluted bakelite skirt with brushed aluminium center cap and bold cream-ivory pointer line pointing straight UP to 12 o\'clock.',
  },
  {
    id: 'knob-basalt',
    category: 'knob',
    instrument: 'basalt',
    rawFile: 'art/raw/knob-basalt.jpg',
    chromaKey: { color: [255, 0, 255], threshold: 88, feather: 34, circularCrop: 0.46 },
    outputs: [{ id: 'knob-basalt', file: 'art/processed/knobs/basalt.png', width: 256, height: 256, mode: 'chroma-square' }],
    prompt: 'Single isolated circular classic 1980s acid bass synthesizer rotary knob photographed strictly flat top-down orthographic view (dead-center, zero perspective), placed on a completely flat uniform bright magenta chroma-key background (#FF00FF, no shadows on the magenta). Material: dark charcoal ribbed rubberized skirt with brushed silver top disc and bright phosphor-green (#4ADE80) pointer stripe pointing straight UP to 12 o\'clock.',
  },

  // --- DIAL SCALE RINGS (2 styles: light-markings for dark panels, dark-markings for light panels) ---
  {
    id: 'dial-ring-light',
    category: 'dial',
    instrument: 'shared',
    rawFile: 'art/raw/dial-ring-light.jpg',
    chromaKey: { color: [0, 255, 0], threshold: 95, feather: 35 },
    outputs: [{ id: 'dial-ring-light', file: 'art/processed/controls/dial-ring-light.png', width: 256, height: 256, mode: 'chroma-square' }],
    prompt: 'Single isolated precision engraved circular synthesizer dial scale ring photographed strictly flat top-down orthographic view on a completely flat uniform bright neon green chroma-key background (#00FF00). A crisp thin brushed-silver ring of 21 radial tick marks spanning from 7 o\'clock clockwise to 5 o\'clock (270-degree arc, leaving bottom gap open) with slightly longer ticks at 7, 12, and 5 o\'clock, and completely hollow bright green (#00FF00) center inside the ring. No knob in center, crisp metallic precision.',
  },
  {
    id: 'dial-ring-dark',
    category: 'dial',
    instrument: 'shared',
    rawFile: 'art/raw/dial-ring-dark.jpg',
    chromaKey: { color: [0, 255, 0], threshold: 95, feather: 35 },
    outputs: [{ id: 'dial-ring-dark', file: 'art/processed/controls/dial-ring-dark.png', width: 256, height: 256, mode: 'chroma-square' }],
    prompt: 'Single isolated precision dark-ink engraved circular synthesizer dial scale ring photographed strictly flat top-down orthographic view on a completely flat uniform bright neon green chroma-key background (#00FF00). A crisp thin charcoal-graphite ring of 21 radial tick marks spanning from 7 o\'clock clockwise to 5 o\'clock (270-degree arc, leaving bottom gap open) with slightly longer ticks at 7, 12, and 5 o\'clock, and completely hollow bright green (#00FF00) center inside the ring. No knob in center.',
  },

  // --- SLIDER / FADER KIT (vertical track + cap on chroma-key) ---
  {
    id: 'slider-kit',
    category: 'slider',
    instrument: 'shared',
    rawFile: 'art/raw/slider-kit.jpg',
    chromaKey: { color: [255, 0, 255], threshold: 88, feather: 32 },
    outputs: [
      { id: 'slider-track', file: 'art/processed/controls/slider-track.png', width: 96, height: 280, mode: 'chroma-crop', crop: [0.08, 0.03, 0.36, 0.94], fit: 'contain' },
      { id: 'slider-cap', file: 'art/processed/controls/slider-cap.png', width: 96, height: 144, mode: 'chroma-crop', crop: [0.56, 0.25, 0.36, 0.50], fit: 'contain' },
    ],
    prompt: 'Two isolated hardware synthesizer fader components arranged cleanly side by side (left half and right half, wide spacing) in strictly flat top-down orthographic view on a completely flat uniform bright magenta chroma-key background (#FF00FF, no shadows on magenta). Left half: a single vertical recessed dark metal fader slot track with fine horizontal tick marks along both sides. Right half: a single rectangular machined dark anodized aluminium concave fader cap with a crisp white horizontal center indicator stripe.',
  },

  // --- TOGGLE SWITCHES (OFF / ON side-by-side) ---
  {
    id: 'switch-kit',
    category: 'switch',
    instrument: 'shared',
    rawFile: 'art/raw/switch-kit.jpg',
    chromaKey: { color: [255, 0, 255], threshold: 88, feather: 32 },
    outputs: [
      { id: 'switch-off', file: 'art/processed/controls/switch-off.png', width: 160, height: 160, mode: 'chroma-crop-fixed', crop: [0.11, 0.14, 0.34, 0.64] },
      { id: 'switch-on', file: 'art/processed/controls/switch-on.png', width: 160, height: 160, mode: 'chroma-crop-fixed', crop: [0.55, 0.14, 0.34, 0.64] },
    ],
    prompt: 'Two isolated vintage metallic hardware synthesizer toggle switches side by side (left half and right half, well separated) photographed strictly flat top-down orthographic view on a completely flat uniform bright magenta chroma-key background (#FF00FF, no shadows on magenta). Left switch: chrome hex nut collar with metallic bat toggle lever flipped DOWN (OFF position, subtle unlit dark indicator dot above). Right switch: identical chrome hex nut collar with metallic bat toggle lever flipped UP (ON position, warm glowing amber-white LED dot above).',
  },

  // --- SEQUENCER STEP PADS (3 states side-by-side: OFF, ARMED, ACTIVE) ---
  {
    id: 'pad-kit',
    category: 'pad',
    instrument: 'foundry',
    rawFile: 'art/raw/pad-kit.jpg',
    chromaKey: { color: [255, 0, 255], threshold: 88, feather: 32 },
    outputs: [
      { id: 'pad-off', file: 'art/processed/controls/pad-off.png', width: 160, height: 160, mode: 'chroma-crop', crop: [0.04, 0.20, 0.31, 0.60], fit: 'fill', pad: 0 },
      { id: 'pad-on', file: 'art/processed/controls/pad-on.png', width: 160, height: 160, mode: 'chroma-crop', crop: [0.35, 0.20, 0.31, 0.60], fit: 'fill', pad: 0 },
      { id: 'pad-active', file: 'art/processed/controls/pad-active.png', width: 160, height: 160, mode: 'chroma-crop', crop: [0.66, 0.20, 0.31, 0.60], fit: 'fill', pad: 0 },
    ],
    prompt: 'Three isolated square-rectangular tactile hardware drum machine step buttons arranged neatly in a horizontal row of 3 (left, center, right with wide gaps) photographed strictly flat top-down orthographic view on a completely flat uniform bright magenta chroma-key background (#FF00FF). Left pad: matte charcoal rubberized step key with unlit dark translucent LED strip at top. Center pad: identical charcoal step key with warm safety-orange (#FF6B1A) illuminated LED strip and subtle backlit rim. Right pad: identical step key glowing brightly with vivid white-amber active trigger illumination.',
  },

  // --- PIANO KEYBOARD SPRITES (2 key styles: Classic Ivory/Ebony & Modern Obsidian/Slate) ---
  {
    id: 'keys-classic',
    category: 'keyboard',
    instrument: 'shared',
    rawFile: 'art/raw/keys-classic.jpg',
    chromaKey: { color: [255, 0, 255], threshold: 88, feather: 32 },
    outputs: [
      { id: 'key-classic-white', file: 'art/processed/keys/classic-white.png', width: 84, height: 240, mode: 'chroma-crop', crop: [0.06, 0.06, 0.23, 0.88], fit: 'fill', pad: 0 },
      { id: 'key-classic-white-down', file: 'art/processed/keys/classic-white-down.png', width: 84, height: 240, mode: 'chroma-crop', crop: [0.30, 0.06, 0.23, 0.88], fit: 'fill', pad: 0 },
      { id: 'key-classic-black', file: 'art/processed/keys/classic-black.png', width: 56, height: 160, mode: 'chroma-crop', crop: [0.54, 0.06, 0.20, 0.88], fit: 'fill', pad: 0 },
      { id: 'key-classic-black-down', file: 'art/processed/keys/classic-black-down.png', width: 56, height: 160, mode: 'chroma-crop', crop: [0.74, 0.06, 0.20, 0.88], fit: 'fill', pad: 0 },
    ],
    prompt: 'Four isolated individual synthesizer piano keys arranged neatly side by side in a row of 4 (clearly separated, vertical orientation) photographed strictly flat top-down orthographic view on a completely flat uniform bright magenta chroma-key background (#FF00FF). Key 1 (left): sleek boutique warm vintage ivory-cream white piano key, subtle bevels, unpressed. Key 2: same ivory white key depressed slightly with a warm golden-amber backlit glow along its top seam. Key 3: matte sculpted ebony black sharp key, unpressed. Key 4 (right): same ebony black sharp key depressed with a warm amber backlit edge glow.',
  },
  {
    id: 'keys-dark',
    category: 'keyboard',
    instrument: 'shared',
    rawFile: 'art/raw/keys-dark.jpg',
    chromaKey: { color: [255, 0, 255], threshold: 88, feather: 32 },
    outputs: [
      { id: 'key-dark-white', file: 'art/processed/keys/dark-white.png', width: 84, height: 240, mode: 'chroma-crop', crop: [0.08, 0.06, 0.20, 0.88], fit: 'fill', pad: 0 },
      { id: 'key-dark-white-down', file: 'art/processed/keys/dark-white-down.png', width: 84, height: 240, mode: 'chroma-crop', crop: [0.29, 0.06, 0.20, 0.88], fit: 'fill', pad: 0 },
      { id: 'key-dark-black', file: 'art/processed/keys/dark-black.png', width: 56, height: 160, mode: 'chroma-crop', crop: [0.53, 0.06, 0.18, 0.72], fit: 'fill', pad: 0 },
      { id: 'key-dark-black-down', file: 'art/processed/keys/dark-black-down.png', width: 56, height: 160, mode: 'chroma-crop', crop: [0.74, 0.06, 0.18, 0.72], fit: 'fill', pad: 0 },
    ],
    prompt: 'Four isolated individual modern boutique synthesizer keys arranged neatly side by side in a row of 4 (clearly separated, vertical orientation) photographed strictly flat top-down orthographic view on a completely flat uniform bright magenta chroma-key background (#FF00FF). Key 1 (left): cool satin pearl-silver/slate modern synth natural key, crisp machined bevel, unpressed. Key 2: same natural key depressed with a vivid cyan-blue underglow along its upper edge. Key 3: stealth matte anodized obsidian black sharp key, unpressed. Key 4 (right): same obsidian black sharp key depressed with a crisp cyan-blue illuminated edge highlight.',
  },

  // --- PACK GALLERY / RACK BACKDROP ---
  {
    id: 'gallery-backdrop',
    category: 'gallery',
    instrument: 'pack',
    rawFile: 'art/raw/gallery-backdrop.jpg',
    outputs: [{ id: 'gallery-backdrop', file: 'art/processed/pack/gallery-backdrop.jpg', width: 1920, height: 1080, mode: 'cover-jpg' }],
    prompt: `${ORTHO_PREFIX} Luxury modular audio studio hardware rack cabinet wall for "NBT VST PACK". Material: dark architectural matte brushed obsidian aluminium studio rack frame with subtle walnut wood side cheeks, warm overhead gallery spot-lighting casting soft vignette gradients, brushed titanium header fascia across the top 15% featuring the sculpted metallic wordmark "NBT VST PACK" on the left and subtle technical subtitle "SERIES 01 // EIGHT HARDWARE-SKINNED DSP INSTRUMENTS". The central area (y 18% to 92%) is a clean dark recessed brushed-slate equipment bay ready to mount 8 instrument rack modules in a 4x2 grid (leave the center bay clean dark textured steel with subtle rack rails and screw holes, no instruments drawn inside).`,
  },

  // --- DEMO END-CARD POSTER ---
  {
    id: 'end-card',
    category: 'endcard',
    instrument: 'pack',
    rawFile: 'art/raw/end-card.jpg',
    outputs: [{ id: 'end-card', file: 'art/processed/pack/end-card.jpg', width: 1920, height: 1080, mode: 'cover-jpg' }],
    prompt: 'Cinematic 16:9 widescreen studio product end-card poster for "NBT VST PACK". Dark obsidian velvet-slate studio backdrop with dramatic rim lighting illuminating a curated flat-lay composition of real tactile synthesizer materials along the edges (brushed gunmetal aluminium, walnut wood & satin brass, glazed terracotta ceramic, frosted glass, raw concrete with safety orange, burgundy lacquer with gold leaf, glossy bakelite, phosphor green CRT glow). Centered in the dark breathing space: bold sculpted metallic chrome-and-ivory typography reading "NBT VST PACK" with crisp clean sub-caption underneath reading "8 ORIGINAL DSP INSTRUMENTS" and subtle "AUDIOWORKLET • ZERO SAMPLES" technical engraving. Editorial boutique industrial design photography, razor sharp typography, ultra clean.',
  },
];

export const CODE_VISUALS = [
  {
    id: 'live-display-canvas',
    category: 'live-data',
    instrument: 'shared',
    file: 'src/ui/components/DisplayCanvas.ts',
    width: 0,
    height: 0,
    source: 'code',
    placeholder: false,
    prompt: null,
    note: 'Live real-time oscilloscope, wavetable/formant/granular/FM/drum telemetry, and stereo VU meters rendered inside NB3 recessed display bezels.',
  },
];
