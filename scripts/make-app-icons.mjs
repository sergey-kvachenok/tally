// Placeholder app icons until the real Tally mark lands: four strokes and a diagonal.
// Zero dependencies (node:zlib PNG encoder). Run: pnpm icons
// Writes apps/mobile/assets/icons/{icon,icon-dev,adaptive-foreground,adaptive-foreground-dev,adaptive-monochrome}.png
import { mkdirSync, writeFileSync } from 'node:fs';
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
const SIZE = 1024;
const TILE = [0x0b, 0x0b, 0x0b, 255];
const STROKE = [0xd4, 0xff, 0x3f, 255];
const WHITE = [255, 255, 255, 255];
const PLATE = [0xc8, 0x32, 0x1e, 255];
const CLEAR = [0, 0, 0, 0];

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
const encodePng = (pixels) => {
  const raw = Buffer.alloc((SIZE * 4 + 1) * SIZE);
  for (let y = 0; y < SIZE; y += 1) {
    raw[y * (SIZE * 4 + 1)] = 0;
    pixels.copy(raw, y * (SIZE * 4 + 1) + 1, y * SIZE * 4, (y + 1) * SIZE * 4);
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

const canvas = (fill) => {
  const px = Buffer.alloc(SIZE * SIZE * 4);
  for (let i = 0; i < SIZE * SIZE; i += 1) px.set(fill, i * 4);
  return px;
};
const rect = (px, x0, y0, w, h, color) => {
  for (let y = Math.max(0, y0); y < Math.min(SIZE, y0 + h); y += 1)
    for (let x = Math.max(0, x0); x < Math.min(SIZE, x0 + w); x += 1)
      px.set(color, (y * SIZE + x) * 4);
};
const roundedTile = (px, color, radius) => {
  for (let y = 0; y < SIZE; y += 1)
    for (let x = 0; x < SIZE; x += 1) {
      const dx = Math.max(radius - x, 0, x - (SIZE - 1 - radius));
      const dy = Math.max(radius - y, 0, y - (SIZE - 1 - radius));
      if (dx * dx + dy * dy <= radius * radius) px.set(color, (y * SIZE + x) * 4);
    }
};
/** Four vertical strokes and one diagonal, scaled into a square of side `s` centred at (cx, cy). */
const mark = (px, cx, cy, s, color) => {
  const stroke = Math.round(s * 0.11);
  const gap = Math.round(s * 0.2);
  const top = Math.round(cy - s * 0.4);
  const height = Math.round(s * 0.8);
  const left = Math.round(cx - s * 0.42);
  for (let i = 0; i < 4; i += 1) rect(px, left + i * gap, top, stroke, height, color);
  const x1 = Math.round(cx - s * 0.5);
  const x2 = Math.round(cx + s * 0.5);
  for (let x = x1; x < x2; x += 1) {
    const t = (x - x1) / (x2 - x1);
    const y = Math.round(cy + s * 0.42 - t * s * 0.84);
    rect(px, x, y - Math.round(stroke / 2), 1, stroke, color);
  }
};
// 3x5 bitmap glyphs for the DEV plate.
const GLYPHS = {
  D: ['110', '101', '101', '101', '110'],
  E: ['111', '100', '110', '100', '111'],
  V: ['101', '101', '101', '101', '010'],
};
const devPlate = (px) => {
  const plateH = Math.round(SIZE * 0.22);
  rect(px, 0, SIZE - plateH, SIZE, plateH, PLATE);
  const cell = Math.round(plateH * 0.13);
  const word = 'DEV';
  const totalW = word.length * 4 * cell - cell;
  let x = Math.round((SIZE - totalW) / 2);
  const y0 = SIZE - plateH + Math.round((plateH - 5 * cell) / 2);
  for (const ch of word) {
    GLYPHS[ch].forEach((row, r) => {
      [...row].forEach((bit, c) => {
        if (bit === '1') rect(px, x + c * cell, y0 + r * cell, cell, cell, WHITE);
      });
    });
    x += 4 * cell;
  }
};

const write = (name, px) => {
  writeFileSync(join(OUT, name), encodePng(px));
  process.stdout.write(`wrote ${name}\n`);
};

mkdirSync(OUT, { recursive: true });
const centre = SIZE / 2;

const icon = canvas(CLEAR);
roundedTile(icon, TILE, Math.round(SIZE * 0.18));
mark(icon, centre, centre, SIZE * 0.56, STROKE);
write('icon.png', icon);

const iconDev = Buffer.from(icon);
devPlate(iconDev);
write('icon-dev.png', iconDev);

// Adaptive foreground: transparent, mark inside the 66% safe zone.
const fg = canvas(CLEAR);
mark(fg, centre, centre, SIZE * 0.44, STROKE);
write('adaptive-foreground.png', fg);

const fgDev = Buffer.from(fg);
devPlate(fgDev);
write('adaptive-foreground-dev.png', fgDev);

const mono = canvas(CLEAR);
mark(mono, centre, centre, SIZE * 0.44, WHITE);
write('adaptive-monochrome.png', mono);
