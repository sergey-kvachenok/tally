import { describe, expect, it } from 'vitest';

import { timestampSchema } from './row-fields';

describe('a stored timestamp', () => {
  it.each([
    ['2026-01-01T00:00:00.000Z', true],
    ['2024-02-29T23:59:59.999Z', true],
    ['2026-01-01T00:00:00.000z', false],
    ['2026-01-01T00:00:00Z', false],
    ['2026-01-01T00:00:00.1Z', false],
    ['2026-01-01T00:00:00.12Z', false],
    ['2026-01-01T00:00:00.1234Z', false],
    ['2026-01-01T00:00:00.1234567Z', false],
    ['2026-01-01T00:00:00.000+00:00', false],
    ['2026-01-01T00:00:00+16:00', false],
    ['2026-01-01T00:00:00.000', false],
    ['2026-01-01T00:00:00.000Z ', false],
  ])('%s is accepted: %s', (value, accepted) => {
    expect(timestampSchema.safeParse(value).success).toBe(accepted);
  });

  it('is the form Date.toISOString() writes', () => {
    expect(
      timestampSchema.safeParse(new Date(Date.UTC(2026, 0, 5, 10)).toISOString()).success,
    ).toBe(true);
  });
});
