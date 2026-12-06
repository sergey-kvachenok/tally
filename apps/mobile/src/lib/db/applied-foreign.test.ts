import { testUuid } from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import {
  isForeignApplied,
  markForeignApplied,
  pruneForeignApplied,
  toIsoInstant,
} from './applied-foreign';
import { openMigratedNodeDb } from './testing/node-local-db';

describe('applied foreign commands', () => {
  it.each([
    ['Postgres text (Realtime)', '2026-12-06 22:10:49.686123+00', '2026-12-06T22:10:49.686Z'],
    ['ISO (PostgREST)', '2026-12-06T22:10:49.686123+00:00', '2026-12-06T22:10:49.686Z'],
    ['an offset', '2026-12-06 23:10:49+01', '2026-12-06T22:10:49.000Z'],
    ['Z', '2026-12-06T22:10:49Z', '2026-12-06T22:10:49.000Z'],
  ])('reads %s as an ISO instant', (_, text, iso) => {
    expect(toIsoInstant(text)).toBe(iso);
  });

  it('refuses what is not a timestamp', () => {
    expect(toIsoInstant('yesterday')).toBeNull();
    expect(markForeignApplied(openMigratedNodeDb(), testUuid(1), 'yesterday')).toBe(false);
  });

  it('prunes by instant whatever format either side came in', () => {
    const db = openMigratedNodeDb();
    expect(markForeignApplied(db, testUuid(1), '2026-12-06 22:10:49.686123+00')).toBe(true);
    markForeignApplied(db, testUuid(2), '2026-12-06T22:10:51+00:00');
    pruneForeignApplied(db, '2026-12-06 22:10:50+00');
    expect([isForeignApplied(db, testUuid(1)), isForeignApplied(db, testUuid(2))]).toEqual([
      false,
      true,
    ]);
  });
});
