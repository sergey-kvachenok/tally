import { makeUserExercise, TEST_ID, testIsoAt, testUuid } from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { selectLiveExercises } from './live-exercises';
import { createSqliteReadModel } from './sqlite-read-model';
import { openMigratedNodeDb } from './testing/node-local-db';
import { seedChanges } from './testing/seed';
import { writeRowChanges } from './write-row-changes';

const CATALOG = testUuid(90);
const [LIVE, MERGED, ARCHIVED, HIDDEN] = [testUuid(33), testUuid(32), testUuid(34), testUuid(35)];

describe('selectLiveExercises', () => {
  it('offers neither merged, archived nor hidden rows; the catalog lookup takes the live row', () => {
    const db = openMigratedNodeDb();
    const rows = [
      makeUserExercise(),
      makeUserExercise({ id: LIVE, catalogId: CATALOG, name: null }),
      makeUserExercise({ id: MERGED, catalogId: CATALOG, name: null, mergedInto: LIVE }),
      makeUserExercise({ id: ARCHIVED, archivedAt: testIsoAt(0) }),
      makeUserExercise({ id: HIDDEN, hidden: true }),
    ];
    writeRowChanges(db, seedChanges({ user_exercises: rows }));
    expect(selectLiveExercises(db, TEST_ID.User).map((e) => e.id)).toEqual([
      TEST_ID.Exercise,
      LIVE,
    ]);
    expect(createSqliteReadModel(db, TEST_ID.User).getExerciseByCatalogId(CATALOG)?.id).toBe(LIVE);
  });
});
