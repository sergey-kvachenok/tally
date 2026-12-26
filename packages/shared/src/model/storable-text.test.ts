import { describe, expect, it } from 'vitest';

import { BLANK_CHARACTERS, isBlank, isStorableText, lengthOf, startOfText } from './storable-text';

// Text no column stores (NUL, a lone surrogate) is refused by validation, never cleaned.

describe('storable text', () => {
  it.each([
    ['plain and emoji', 'Жим 💪', true],
    ['NUL', 'a\u0000b', false],
    ['a lone high surrogate', 'a\uD83Db', false],
    ['a lone low surrogate at the end', 'a\uDCAA', false],
    ['a high surrogate at the end', 'a\uD83D', false],
  ])('%s', (_, text, ok) => {
    expect(isStorableText(text)).toBe(ok);
  });
});

describe('the start of a text', () => {
  it.each([
    ['a short text', 'Жим', 'Жим'],
    ['a longer one', 'Жим лёжа', 'Жим лё'],
    ['an emoji that fits', 'Жим 💪💪', 'Жим 💪'],
    ['an emoji over the end', 'Жим л💪', 'Жим л'],
  ])('%s', (_, text, start) => {
    expect(startOfText(text, 6)).toBe(start);
  });
});

describe('blank text', () => {
  it('is made of exactly the characters trim() takes off', () => {
    const LAST_CODE_UNIT = 0xffff;
    const trimmed = Array.from({ length: LAST_CODE_UNIT + 1 }, (_, code) =>
      String.fromCharCode(code),
    ).filter((character) => character.trim() === '');
    expect(Array.from(BLANK_CHARACTERS).sort()).toEqual(trimmed.sort());
    expect([isBlank(''), isBlank(' \n\u00a0'), isBlank(' a ')]).toEqual([true, true, false]);
  });

  it('is measured in characters, an emoji being one', () => {
    expect(lengthOf('Жим 💪')).toBe(5);
  });
});
