import { describe, expect, it } from 'vitest';

import { offsetToReveal } from './offset-to-reveal';

const field = { top: 560, bottom: 590 };

describe('offsetToReveal', () => {
  it('scrolls down just enough for a field the keyboard covers', () => {
    expect(offsetToReveal(field, { offset: 0, height: 400 }, 24)).toBe(214);
  });

  it('stays where it is when the field is in sight', () => {
    expect(offsetToReveal(field, { offset: 300, height: 400 }, 24)).toBe(300);
  });

  it('scrolls back up to a field above what is shown, never past the start', () => {
    expect(offsetToReveal(field, { offset: 580, height: 400 }, 24)).toBe(536);
    expect(offsetToReveal({ top: 10, bottom: 40 }, { offset: 90, height: 400 }, 24)).toBe(0);
  });

  it('shows the beginning of a field that does not fit', () => {
    expect(offsetToReveal(field, { offset: 0, height: 60 }, 24)).toBe(536);
  });
});
