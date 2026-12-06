import { describe, expect, it } from 'vitest';

import { restOverrunSec } from './rest-overrun';

describe('restOverrunSec', () => {
  it('is the actual rest beyond the plan, never negative', () => {
    expect(restOverrunSec(120, 150)).toBe(30);
    expect(restOverrunSec(120, 90)).toBe(0);
  });

  it('treats a missing value as zero, like the generated SQL column', () => {
    expect(restOverrunSec(null, 45)).toBe(45);
    expect(restOverrunSec(90, null)).toBe(0);
  });
});
