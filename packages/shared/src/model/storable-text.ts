// Text as a column stores it: what Postgres can hold, and what counts as nothing written.

const HIGH_SURROGATE_MIN = 0xd800;
const LOW_SURROGATE_MIN = 0xdc00;
const LOW_SURROGATE_END = 0xe000;

/**
 * Text Postgres can store: no NUL and no lone surrogate (text and jsonb refuse both, and the
 * whole apply_commands call would fail). Validation refuses such text, it never cleans it.
 */
export const isStorableText = (text: string): boolean => {
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (code === 0) return false;
    if (code >= HIGH_SURROGATE_MIN && code < LOW_SURROGATE_MIN) {
      const next = text.charCodeAt(i + 1);
      if (!(next >= LOW_SURROGATE_MIN && next < LOW_SURROGATE_END)) return false;
      i += 1;
    } else if (code >= LOW_SURROGATE_MIN && code < LOW_SURROGATE_END) return false;
  }
  return true;
};

/**
 * The start of a text that fits a field of `maxUnits` UTF-16 units, as a field counts them: a
 * character of two units (an emoji) goes in whole or not at all.
 */
export const startOfText = (text: string, maxUnits: number): string => {
  const last = text.charCodeAt(maxUnits - 1);
  const isSplit = text.length > maxUnits && last >= HIGH_SURROGATE_MIN && last < LOW_SURROGATE_MIN;
  return text.slice(0, isSplit ? maxUnits - 1 : maxUnits);
};

/**
 * The characters `trim()` takes off the ends of a text. A text of nothing else is blank: the check
 * rendered for Postgres is given the same characters, since its own idea of a space is another one.
 */
export const BLANK_CHARACTERS =
  '\t\n\v\f\r \u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff';

export const isBlank = (text: string): boolean =>
  Array.from(text).every((character) => BLANK_CHARACTERS.includes(character));

/** The length of a text in characters as Postgres counts them (code points, not UTF-16 units). */
export const lengthOf = (text: string): number => Array.from(text).length;
