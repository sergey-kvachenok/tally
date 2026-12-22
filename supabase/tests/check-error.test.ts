import { describe, expect, it } from 'vitest';

import { CheckError, printableCode, printableReason } from '../live/check-error';

// The output of the live check may be shown to others: it never quotes an answer of the server.

const parseError = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch (error) {
    return error;
  }
};

describe('what the live check prints of a failure', () => {
  it('is its own fixed words, or only the name of any other error', () => {
    expect(printableReason(new CheckError('expected: a row'))).toBe('expected: a row');
    const quoting = parseError('<html>private</html>');
    expect(String(quoting)).toContain('<html>');
    expect(printableReason(quoting)).toBe('an unexpected SyntaxError');
  });

  it('is a code only when the server answered one', () => {
    expect(printableCode('PGRST116')).toBe('PGRST116');
    expect(printableCode('row of a@b.example')).toBe('none readable');
    expect(printableCode(undefined)).toBe('none readable');
  });
});
