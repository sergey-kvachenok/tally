import { describe, expect, it } from 'vitest';

import { framesInLines, type Measured, orderUnder } from './frames-in-lines';

const measuredOf = (width: number, sizes: Readonly<Record<string, readonly [number, number]>>) => ({
  width,
  sizes: new Map(
    Object.entries(sizes).map(([id, [wide, high]]) => [id, { width: wide, height: high }]),
  ),
});
/** Three in a line; «d» is higher than the others, and the last line has one. */
const GRID = measuredOf(300, {
  a: [100, 50],
  b: [100, 50],
  c: [100, 50],
  d: [100, 80],
  e: [100, 50],
  f: [100, 50],
  g: [100, 50],
});
const GRID_ORDER = 'abcdefg'.split('');
/** One under another, of different heights. */
const COLUMN = measuredOf(300, { a: [300, 40], b: [300, 200], c: [300, 40] });

const at = (order: readonly string[], measured: Measured, id: string) =>
  framesInLines(order, measured).frames.get(id);

describe('framesInLines', () => {
  it('puts elements side by side while they fit; a line is as high as its highest', () => {
    expect(at(GRID_ORDER, GRID, 'c')).toEqual({ x: 200, y: 0, width: 100, height: 50 });
    expect(at(GRID_ORDER, GRID, 'e')).toEqual({ x: 100, y: 50, width: 100, height: 80 });
    expect(at(GRID_ORDER, GRID, 'g')).toEqual({ x: 0, y: 130, width: 100, height: 50 });
    expect(framesInLines(GRID_ORDER, GRID).height).toBe(180);
  });

  it('the height goes with the element to its new line', () => {
    const order = 'dabcefg'.split('');
    expect(at(order, GRID, 'b')).toEqual({ x: 200, y: 0, width: 100, height: 80 });
    expect(at(order, GRID, 'c')).toEqual({ x: 0, y: 80, width: 100, height: 50 });
  });

  it('one as wide as the list has a line of its own', () => {
    expect(at(['a', 'b', 'c'], COLUMN, 'c')).toEqual({ x: 0, y: 240, width: 300, height: 40 });
    expect(framesInLines(['a', 'b', 'c'], COLUMN).height).toBe(280);
  });

  it('a pixel the layout rounded up breaks no line, and an empty list has no height', () => {
    const rounded = measuredOf(100, { a: [33.5, 10], b: [33.5, 10], c: [33.5, 10] });
    expect(at(['a', 'b', 'c'], rounded, 'c')?.y).toBe(0);
    expect(framesInLines([], GRID).height).toBe(0);
  });
});

describe('orderUnder', () => {
  const grid = (id: string, x: number, y: number) =>
    orderUnder(GRID_ORDER, { id, middle: { x, y } }, GRID).join('');

  it('is the same where the element was lifted', () => {
    expect(grid('a', 50, 25)).toBe('abcdefg');
    expect(grid('e', 150, 90)).toBe('abcdefg');
  });

  it('changes once the middle of the element is nearer to another place', () => {
    expect(grid('a', 99, 25)).toBe('abcdefg');
    expect(grid('a', 101, 25)).toBe('bacdefg');
    expect(grid('a', 250, 25)).toBe('bcadefg');
  });

  it('goes up and down the lines', () => {
    expect(grid('a', 150, 90)).toBe('bcdeafg');
    expect(grid('g', 150, 25)).toBe('agbcdef');
  });

  it('beside the last line that is not full, and far outside, the nearest place is taken', () => {
    expect(grid('a', 260, 160)).toBe('bcdefga');
    expect(grid('a', 260, 400)).toBe('bcdefga');
    expect(grid('b', 900, 900)).toBe('acdefgb');
    expect(grid('g', -500, -500)).toBe('gabcdef');
  });

  it('of different heights, one passes a high one half way, and the high one passes a low one early', () => {
    const column = (id: string, y: number) =>
      orderUnder(['a', 'b', 'c'], { id, middle: { x: 150, y } }, COLUMN).join('');
    expect(column('a', 119)).toBe('abc');
    expect(column('a', 121)).toBe('bac');
    expect(column('b', 159)).toBe('abc');
    expect(column('b', 161)).toBe('acb');
    expect(column('b', 119)).toBe('bac');
  });
});
