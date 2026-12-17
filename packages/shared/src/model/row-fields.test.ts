import { describe, expect, it } from 'vitest';

import { timestampSchema } from './row-fields';

// Which strings a stored timestamp accepts is the clientTs corpus's
// (src/commands/client-ts-corpus.test.ts); here only that it is the form the phone writes.

describe('a stored timestamp', () => {
  it('is the form Date.toISOString() writes', () => {
    expect(
      timestampSchema.safeParse(new Date(Date.UTC(2026, 0, 5, 10)).toISOString()).success,
    ).toBe(true);
  });
});
