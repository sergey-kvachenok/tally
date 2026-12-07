import { describe, expect, it } from 'vitest';

import { parseDurationInput, parseNumberInput } from './number-input';

describe('parseNumberInput', () => {
  it('reads dot and comma as the same separator', () => {
    expect(parseNumberInput('82,5')).toBe(82.5);
    expect(parseNumberInput('82.5')).toBe(82.5);
    expect(parseNumberInput(' 100 ')).toBe(100);
    expect(parseNumberInput(',5')).toBe(0.5);
    expect(parseNumberInput('5,')).toBe(5);
  });

  it('refuses what is not a non-negative decimal', () => {
    for (const text of ['', 'abc', '1,2,3', '-5', '1.2.3', '5 kg']) {
      expect(parseNumberInput(text), text).toBeNull();
    }
  });
});

describe('parseDurationInput', () => {
  it('reads m:ss and plain seconds', () => {
    expect(parseDurationInput('1:30')).toBe(90);
    expect(parseDurationInput('45')).toBe(45);
    expect(parseDurationInput('1:75')).toBeNull();
  });
});
