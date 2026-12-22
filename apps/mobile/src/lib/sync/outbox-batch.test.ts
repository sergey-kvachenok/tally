import { describe, expect, it } from 'vitest';

import { utf8Length } from './outbox-batch';

// What the batches do to the requests: sync-pass.test.ts.

describe('utf8Length', () => {
  it.each([
    ['', 0],
    ['a', 1],
    ['ж', 2],
    ['€', 3],
    ['💪', 4],
    ['aЖ💪€', 1 + 2 + 4 + 3],
  ])('%s', (text, bytes) => {
    expect(utf8Length(text)).toBe(bytes);
  });
});
