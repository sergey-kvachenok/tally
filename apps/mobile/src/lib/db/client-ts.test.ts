import { testIsoAt } from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { clientTsAt, keepClientTs } from './client-ts';
import { openMigratedNodeDb } from './testing/node-local-db';

describe('the clientTs of a change', () => {
  it('is the wall clock’s time, never earlier than the last one', () => {
    const db = openMigratedNodeDb();
    expect(clientTsAt(db, testIsoAt(10))).toBe('2026-01-05T10:00:10.000Z');
    keepClientTs(db, testIsoAt(10));
    expect(clientTsAt(db, testIsoAt(5))).toBe('2026-01-05T10:00:10.000Z');
    expect(clientTsAt(db, testIsoAt(11))).toBe('2026-01-05T10:00:11.000Z');
  });

  it('that went back with its gesture is not the last one', () => {
    const db = openMigratedNodeDb();
    keepClientTs(db, testIsoAt(10));
    expect(() =>
      db.transaction(() => {
        keepClientTs(db, testIsoAt(20));
        throw new Error('rolled back');
      }),
    ).toThrow('rolled back');
    expect(clientTsAt(db, testIsoAt(15))).toBe('2026-01-05T10:00:15.000Z');
  });
});
