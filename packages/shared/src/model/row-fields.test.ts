import { describe, expect, it } from 'vitest';

import { timestampSchema } from './row-fields';

// Every stored time and the clientTs of a command have this one form.

const STRINGS: readonly (readonly [value: string, accepted: boolean])[] = [
  // The canonical form: UTC `Z`, three fraction digits, a four-digit year from 0001.
  ['2026-01-01T00:00:00.000Z', true],
  ['1969-12-31T23:59:59.999Z', true],
  ['0001-01-01T00:00:00.000Z', true],
  ['9999-12-31T23:59:59.999Z', true],
  ['2024-02-29T23:59:59.999Z', true],
  ['2000-02-29T00:00:00.000Z', true],
  // Outside the supported years: there is no year 0, and the year has four digits.
  ['0000-01-01T00:00:00.000Z', false],
  ['0000-12-31T23:59:59.999Z', false],
  ['10000-01-01T00:00:00.000Z', false],
  ['+012026-01-01T00:00:00.000Z', false],
  ['-2026-01-01T00:00:00.000Z', false],
  ['2026-01-01T00:00:00.000Z BC', false],
  // Another spelling of a valid instant.
  ['2026-01-01T00:00:00.000z', false],
  ['2026-01-01t00:00:00.000Z', false],
  ['2026-01-01 00:00:00.000Z', false],
  ['2026-01-01T00:00:00Z', false],
  ['2026-01-01T00:00:00.1Z', false],
  ['2026-01-01T00:00:00.12Z', false],
  ['2026-01-01T00:00:00.1234Z', false],
  ['2026-01-01T00:00:00.1230001Z', false],
  ['2026-01-01T00:00:00,000Z', false],
  ['2026-01-01T00:00:00.000+00:00', false],
  ['2026-01-01T01:00:00.000+01:00', false],
  ['2026-01-01T00:00:00.000', false],
  ['2026-1-01T00:00:00.000Z', false],
  [' 2026-01-01T00:00:00.000Z', false],
  ['2026-01-01T00:00:00.000Z ', false],
  ['2026-01-01T00:00:00.000Z\n', false],
  ['２０２６-01-01T00:00:00.000Z', false],
  // Times and dates that do not exist as written.
  ['2026-01-01T24:00:00.000Z', false],
  ['2026-01-01T23:59:60.000Z', false],
  ['2026-02-29T00:00:00.000Z', false],
  ['2100-02-29T00:00:00.000Z', false],
  ['1900-02-29T00:00:00.000Z', false],
  ['2026-04-31T00:00:00.000Z', false],
  ['2026-13-01T00:00:00.000Z', false],
  // Words that are no instant.
  ['infinity', false],
  ['-infinity', false],
  ['now', false],
  ['today', false],
  ['epoch', false],
  ['', false],
];

describe('a stored timestamp', () => {
  it('is the form Date.toISOString() writes', () => {
    expect(
      timestampSchema.safeParse(new Date(Date.UTC(2026, 0, 5, 10)).toISOString()).success,
    ).toBe(true);
  });

  it.each(STRINGS)('%j is accepted: %s', (value, accepted) => {
    expect(timestampSchema.safeParse(value).success).toBe(accepted);
  });
});
