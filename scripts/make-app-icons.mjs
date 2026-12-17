// pnpm icons — the five app icons from the one logo: apps/mobile/assets/icons/logo.json (the
// approved sign: four bars of different heights on one baseline, an outlined diagonal stroke,
// dark ground, accent colour; geometry in a 160-unit box). Zero dependencies (node:zlib PNG
// encoder); shapes are rendered with 4×4 supersampling. Writes into apps/mobile/assets/icons:
//   icon.png                      the full logo, ground tile included (store / legacy icon)
//   icon-dev.png                  the same with the DEV plate along the bottom
//   adaptive-foreground.png       bars and stroke only, inside the 66 dp safe circle of the
//                                 108 dp adaptive layer; the ground is the layer behind it
//                                 (app.config.ts takes its colour from logo.json)
//   adaptive-foreground-dev.png   the same with the DEV plate inside the visible area
//   adaptive-monochrome.png       the same shape in one colour (Android 13+ themed icons)
// The stroke's outline is painted in the ground colour on the full icon and cut out (made
// transparent) on the adaptive layers, so the shape is the same on every ground.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

const OUT = join(
  dirname(fileURLToPath(import.meta.url)),
  '..',
  'apps',
  'mobile',
  'assets',
  'icons',
);
const LOGO = JSON.parse(readFileSync(join(OUT, 'logo.json'), 'utf8'));
const SIZE = 1024;
const SAMPLES = 4;
/** Android adaptive icons: a 108 dp layer whose safe zone is a circle of 66 dp. */
const ADAPTIVE_SAFE_RADIUS = 33 / 108;
const WHITE = [255, 255, 255];
// The DEV plate of the dev build: a red band with white letters.
const PLATE = [0xc8, 0x32, 0x1e];

const rgbOf = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const GROUND = rgbOf(LOGO.colors.ground);
const MARK = rgbOf(LOGO.colors.mark);

// ---- PNG ----
const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
};
const encodePng = (canvas) => {
  const raw = Buffer.alloc((SIZE * 4 + 1) * SIZE);
  for (let y = 0; y < SIZE; y += 1) {
    raw[y * (SIZE * 4 + 1)] = 0;
    for (let x = 0; x < SIZE; x += 1) {
      const i = (y * SIZE + x) * 4;
      const o = y * (SIZE * 4 + 1) + 1 + x * 4;
      for (let k = 0; k < 4; k += 1) raw[o + k] = Math.round(canvas[i + k] * 255);
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(SIZE, 0);
  ihdr.writeUInt32BE(SIZE, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
};

// ---- shapes: an inside test and a bounding box, in canvas pixels ----
const insidePolygon = (points) => (x, y) => {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i, i += 1) {
    const [xi, yi] = points[i];
    const [xj, yj] = points[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
};
const polygon = (points) => ({
  inside: insidePolygon(points),
  box: [
    Math.min(...points.map((p) => p[0])),
    Math.min(...points.map((p) => p[1])),
    Math.max(...points.map((p) => p[0])),
    Math.max(...points.map((p) => p[1])),
  ],
});
const rect = (x, y, w, h) =>
  polygon([
    [x, y],
    [x + w, y],
    [x + w, y + h],
    [x, y + h],
  ]);
const roundedSquare = (x, y, side, radius) => ({
  inside: (px, py) => {
    const dx = Math.max(x + radius - px, 0, px - (x + side - radius));
    const dy = Math.max(y + radius - py, 0, py - (y + side - radius));
    return (
      px >= x && px <= x + side && py >= y && py <= y + side && dx * dx + dy * dy <= radius * radius
    );
  },
  box: [x, y, x + side, y + side],
});

// ---- painting: straight alpha, each shape with its coverage ----
const blank = () => new Float64Array(SIZE * SIZE * 4);
const coverage = (shape, px, py) => {
  let hits = 0;
  for (let sy = 0; sy < SAMPLES; sy += 1)
    for (let sx = 0; sx < SAMPLES; sx += 1)
      if (shape.inside(px + (sx + 0.5) / SAMPLES, py + (sy + 0.5) / SAMPLES)) hits += 1;
  return hits / (SAMPLES * SAMPLES);
};
const eachPixel = (shape, fn) => {
  const [x0, y0, x1, y1] = shape.box;
  for (let y = Math.max(0, Math.floor(y0)); y < Math.min(SIZE, Math.ceil(y1)); y += 1)
    for (let x = Math.max(0, Math.floor(x0)); x < Math.min(SIZE, Math.ceil(x1)); x += 1) {
      const c = coverage(shape, x, y);
      if (c > 0) fn((y * SIZE + x) * 4, c);
    }
};
/** Source-over of an opaque colour at the shape's coverage. */
const paint = (canvas, shape, rgb) =>
  eachPixel(shape, (i, c) => {
    const a = canvas[i + 3];
    const out = c + a * (1 - c);
    for (let k = 0; k < 3; k += 1)
      canvas[i + k] = ((rgb[k] / 255) * c + canvas[i + k] * a * (1 - c)) / out;
    canvas[i + 3] = out;
  });
/** Erases the shape: what is under it becomes transparent. */
const cut = (canvas, shape) =>
  eachPixel(shape, (i, c) => {
    canvas[i + 3] *= 1 - c;
  });

// ---- the logo in canvas space: the 160-unit box at (left, top), `unit` pixels per unit ----
const placed = ({ left, top, unit }) => {
  const at = ([x, y]) => [left + x * unit, top + y * unit];
  return {
    ground: roundedSquare(left, top, LOGO.viewBox * unit, LOGO.groundRadius * unit),
    bars: LOGO.bars.map(([x, y, w, h]) =>
      rect(left + x * unit, top + y * unit, w * unit, h * unit),
    ),
    outline: polygon(LOGO.stroke.outline.map(at)),
    fill: polygon(LOGO.stroke.fill.map(at)),
  };
};

/** The whole box fills the canvas: the full icon. */
const FULL = placed({ left: 0, top: 0, unit: SIZE / LOGO.viewBox });

/** Bars and stroke scaled so their farthest vertex lies on the adaptive safe circle. */
const ADAPTIVE = (() => {
  const centre = LOGO.viewBox / 2;
  const vertices = [
    ...LOGO.bars.flatMap(([x, y, w, h]) => [
      [x, y],
      [x + w, y],
      [x, y + h],
      [x + w, y + h],
    ]),
    ...LOGO.stroke.outline,
    ...LOGO.stroke.fill,
  ];
  const reach = Math.max(...vertices.map(([x, y]) => Math.hypot(x - centre, y - centre)));
  const unit = (ADAPTIVE_SAFE_RADIUS * SIZE) / reach;
  const offset = SIZE / 2 - centre * unit;
  return placed({ left: offset, top: offset, unit });
})();

/** The part of `shape` inside `within` (the full icon keeps everything on its tile). */
const clipped = (shape, within) => ({
  inside: (x, y) => shape.inside(x, y) && within.inside(x, y),
  box: shape.box,
});

/**
 * Bars, then the stroke over them with its outline in the ground colour (on the tile; the
 * outline's corner reaches a fraction of a unit past the tile's rounded corner) or cut out.
 */
const drawMark = (canvas, logo, { markRgb, outline }) => {
  for (const bar of logo.bars) paint(canvas, bar, markRgb);
  if (outline === null) cut(canvas, logo.outline);
  else paint(canvas, clipped(logo.outline, logo.ground), outline);
  paint(canvas, logo.fill, markRgb);
};

// ---- the DEV plate: a band with "DEV" in 3×5 cells ----
const GLYPHS = {
  D: ['110', '101', '101', '101', '110'],
  E: ['111', '100', '110', '100', '111'],
  V: ['101', '101', '101', '101', '010'],
};
/** A band from `top` to `bottom` (fractions of the canvas), the word `cell` pixels per cell. */
const devPlate = (canvas, { top, bottom, cell }) => {
  const y0 = Math.round(top * SIZE);
  const y1 = Math.round(bottom * SIZE);
  paint(canvas, rect(0, y0, SIZE, y1 - y0), PLATE);
  const word = 'DEV';
  const width = word.length * 4 * cell - cell;
  let x = Math.round((SIZE - width) / 2);
  const glyphTop = y0 + Math.round((y1 - y0 - 5 * cell) / 2);
  for (const letter of word) {
    GLYPHS[letter].forEach((row, r) => {
      [...row].forEach((bit, c) => {
        if (bit === '1') paint(canvas, rect(x + c * cell, glyphTop + r * cell, cell, cell), WHITE);
      });
    });
    x += 4 * cell;
  }
};
/** The full icon's plate: the bottom of the tile, as before the logo. */
const FULL_PLATE = { top: 0.78, bottom: 1, cell: 29 };
/** The adaptive layer's plate: under the bars, inside the visible part of the layer. */
const ADAPTIVE_PLATE = { top: 0.67, bottom: 0.8, cell: 20 };

const write = (name, canvas) => {
  writeFileSync(join(OUT, name), encodePng(canvas));
  process.stdout.write(`wrote ${name}\n`);
};

const icon = blank();
paint(icon, FULL.ground, GROUND);
drawMark(icon, FULL, { markRgb: MARK, outline: GROUND });
write('icon.png', icon);

const iconDev = Float64Array.from(icon);
devPlate(iconDev, FULL_PLATE);
write('icon-dev.png', iconDev);

const foreground = blank();
drawMark(foreground, ADAPTIVE, { markRgb: MARK, outline: null });
write('adaptive-foreground.png', foreground);

const foregroundDev = Float64Array.from(foreground);
devPlate(foregroundDev, ADAPTIVE_PLATE);
write('adaptive-foreground-dev.png', foregroundDev);

const monochrome = blank();
drawMark(monochrome, ADAPTIVE, { markRgb: WHITE, outline: null });
write('adaptive-monochrome.png', monochrome);
