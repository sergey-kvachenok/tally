// pnpm icons — renders the app icons from the approved logo (`ICON_FILE.logo`, used as it is;
// the file names and how the logo's colours are read: apps/mobile/app-icons.ts). sharp (librsvg)
// rasterizes the SVG; nothing here draws a shape. Writes next to the logo:
//   ICON_FILE.icon                the logo rendered at SIZE×SIZE (launcher, store, splash)
//   ICON_FILE.adaptiveForeground  the logo rendered smaller and centred on a transparent
//                                 adaptive layer, so every pixel of its mark colour lies inside
//                                 the safe circle that any launcher mask keeps; the tile around
//                                 the sign sits on the adaptive background, which app.config.ts
//                                 sets to the logo's ground colour
//   ICON_FILE.adaptiveMonochrome  the foreground with each pixel's share of the mark colour as
//                                 its alpha (Android 13+ themed icons): the mark opaque, the
//                                 rest clear
// The same logo and sharp version give byte-identical files.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import sharp from 'sharp';

// Node loads this import-free file directly (type stripping).
import { ICON_FILE, ICONS_DIR, logoColors } from '../apps/mobile/app-icons.ts';

const DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'apps', 'mobile', ICONS_DIR);
const SIZE = 1024;
/** Android adaptive icons: a 108 dp layer; every launcher mask keeps a centred 66 dp circle. */
const ADAPTIVE_LAYER_DP = 108;
const SAFE_DIAMETER_DP = 66;
const SAFE_RADIUS = (SIZE * SAFE_DIAMETER_DP) / ADAPTIVE_LAYER_DP / 2;
/** sharp reads an SVG's own width and height at this density. */
const SVG_DPI = 72;
const CHANNELS = 4;
const PNG = { compressionLevel: 9 };

const svg = readFileSync(join(DIR, ICON_FILE.logo));
const colors = logoColors(svg.toString('utf8'));
const rgbOf = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const GROUND = rgbOf(colors.ground);
const MARK = rgbOf(colors.mark);
const { width: svgWidth, height: svgHeight } = await sharp(svg).metadata();
assert.equal(svgWidth, svgHeight, 'the logo must be square');

/** The logo rasterized by sharp at `side`×`side` px. */
const renderLogo = (side) => sharp(svg, { density: (SVG_DPI * side) / svgWidth });

/** The RGBA pixels of a SIZE×SIZE image. */
const rawOf = async (image) => {
  const { data, info } = await image.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  assert.deepEqual([info.width, info.height, info.channels], [SIZE, SIZE, CHANNELS]);
  return { data, size: SIZE };
};

/**
 * A pixel's alpha in the mark colour, 0–255: 0 on the ground or outside the logo, 255 on the
 * mark. Rounded down: the colours sharp un-premultiplies carry 8-bit noise on faint edge pixels
 * of the ground, worth less than one alpha level, which must not count as mark.
 */
const markAlpha = (data, at) => {
  let along = 0;
  let span = 0;
  for (let k = 0; k < 3; k += 1) {
    along += (data[at + k] - GROUND[k]) * (MARK[k] - GROUND[k]);
    span += (MARK[k] - GROUND[k]) ** 2;
  }
  // A blend of the two colours lies on the line between them; 8-bit rounding can put it a hair
  // past an end.
  const share = Math.min(1, Math.max(0, along / span));
  return Math.floor(share * data[at + 3]);
};

/** The farthest any pixel with mark colour reaches from the centre, in px (pixel corners). */
const markReach = ({ data, size }) => {
  const centre = size / 2;
  let reach = 0;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      if (markAlpha(data, (y * size + x) * CHANNELS) === 0) continue;
      const dx = Math.abs(x + 0.5 - centre) + 0.5;
      const dy = Math.abs(y + 0.5 - centre) + 0.5;
      reach = Math.max(reach, Math.hypot(dx, dy));
    }
  }
  return reach;
};

/** The logo rendered at `side` px, centred on a transparent SIZE×SIZE layer. */
const adaptiveLayer = async (side) => {
  const margin = (SIZE - side) / 2;
  const clear = { r: 0, g: 0, b: 0, alpha: 0 };
  return rawOf(
    renderLogo(side).extend({
      top: margin,
      bottom: margin,
      left: margin,
      right: margin,
      background: clear,
    }),
  );
};

const write = async (name, image) => {
  await image.png(PNG).toFile(join(DIR, name));
  process.stdout.write(`icons  ${name}\n`);
};

const icon = await rawOf(renderLogo(SIZE));
await write(ICON_FILE.icon, renderLogo(SIZE));

// The largest even logo side (even: the margins stay whole pixels) whose mark stays inside the
// safe circle, measured on the render itself.
const reachShare = markReach(icon) / SIZE;
let side = 2 * Math.floor(SAFE_RADIUS / reachShare / 2);
let layer = await adaptiveLayer(side);
while (markReach(layer) > SAFE_RADIUS) {
  side -= 2;
  layer = await adaptiveLayer(side);
}
const raw = { width: SIZE, height: SIZE, channels: CHANNELS };
await write(ICON_FILE.adaptiveForeground, sharp(layer.data, { raw }));
process.stdout.write(
  `icons  logo side ${side} of ${SIZE} px; mark reach ${markReach(layer).toFixed(1)} px, safe radius ${SAFE_RADIUS.toFixed(1)} px\n`,
);

const monochrome = Buffer.alloc(layer.data.length);
for (let at = 0; at < monochrome.length; at += CHANNELS) {
  monochrome.set([...MARK, markAlpha(layer.data, at)], at);
}
await write(ICON_FILE.adaptiveMonochrome, sharp(monochrome, { raw }));
