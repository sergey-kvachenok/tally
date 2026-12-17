import { describe, expect, it } from 'vitest';

import { isStorableText, textSchema } from './row-fields';

// Text Postgres refuses (NUL, a lone surrogate) is refused by validation, never cleaned.

describe('storable text', () => {
  it.each([
    ['plain and emoji', 'Жим 💪', true],
    ['NUL', 'a\u0000b', false],
    ['a lone high surrogate', 'a\uD83Db', false],
    ['a lone low surrogate at the end', 'a\uDCAA', false],
    ['a high surrogate at the end', 'a\uD83D', false],
  ])('%s', (_, text, ok) => {
    expect(isStorableText(text)).toBe(ok);
    expect(textSchema.safeParse(text).success).toBe(ok);
  });
});
