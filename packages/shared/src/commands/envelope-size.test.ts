import { describe, expect, it } from 'vitest';

import {
  ENVELOPE_BUDGET_BYTES,
  envelopeBytes,
  jsonbText,
  MAX_ENVELOPE_BYTES,
  utf8Length,
} from './envelope-size';

describe('envelope size', () => {
  it('prints JSON as Postgres prints jsonb', () => {
    expect(jsonbText({ a: [1, 2.5, null], b: {}, c: [], d: 'x"y', e: undefined })).toBe(
      '{"a": [1, 2.5, null], "b": {}, "c": [], "d": "x\\"y"}',
    );
  });

  it('counts UTF-8 bytes', () => {
    expect(utf8Length('aЖ💪€')).toBe(1 + 2 + 4 + 3);
    expect(envelopeBytes({ t: 'Ж' })).toBe(utf8Length('{"t": "Ж"}'));
  });

  it('the budget is the cap less a fixed margin', () => {
    expect(MAX_ENVELOPE_BYTES - ENVELOPE_BUDGET_BYTES).toBeGreaterThanOrEqual(64);
  });
});
