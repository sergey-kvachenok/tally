import { COMMAND_KIND } from '@tally/shared/commands';
import { TABLE_NAME } from '@tally/shared/model';
import {
  DEADLIFT,
  makeArchivedExercise,
  makeArchivedGroup,
  makeCatalog,
  makeExerciseEdits,
  makeExerciseEditSet,
  SQUAT,
  TEST_ID,
  testUuid,
} from '@tally/shared/testing';
import { expect, it } from 'vitest';

import { storeShippedCatalog } from '../db/catalog-store';
import { seedChanges } from '../db/testing/seed';
import { snapshotLocalDb } from '../db/testing/snapshot';
import { writeRowChanges } from '../db/write-row-changes';
import { runInverses } from './dispatch-group';
import { createHarness, openSettingsDb } from './testing/harness';

// The rows SQLite deletes by itself with the row they belong to are named by no change of a command, so
// what an «Отменить» deletes is held against the database and not against the memory model alone.

it('a return without a group and its «Отменить» leave the sets of another exercise, whose edits have the id of the row in the archive', () => {
  const db = openSettingsDb();
  storeShippedCatalog(db, makeCatalog(1, SQUAT, DEADLIFT));
  const inArchive = makeArchivedExercise({ id: TEST_ID.ExerciseEdits });
  writeRowChanges(
    db,
    seedChanges({
      [TABLE_NAME.ArchivedGroups]: [makeArchivedGroup({ muscleGroup: 'quads', ownGroupId: null })],
      [TABLE_NAME.ExerciseEdits]: [makeExerciseEdits({ exerciseSlug: 'deadlift' })],
      [TABLE_NAME.ExerciseEditSets]: [makeExerciseEditSet({ reps: 5 })],
      [TABLE_NAME.ArchivedExercises]: [inArchive],
    }),
  );
  const h = createHarness(db);
  const [before, shown] = [snapshotLocalDb(db), h.store.getState()];
  const { exerciseSlug, exerciseId } = inArchive;
  const payload = { exerciseSlug, exerciseId, editsId: testUuid(85) };
  const back = h.dispatch({ kind: COMMAND_KIND.UnarchiveExercise, payload });
  if (!back.ok || back.inverse === null) throw new Error('expected an inverse');
  const { exercise_edits, exercise_edit_sets } = snapshotLocalDb(db);
  expect([exercise_edits?.length, exercise_edit_sets]).toEqual([2, before.exercise_edit_sets]);
  expect(runInverses(h.dispatch, [back.inverse], h.gesture)).toBeNull();
  expect(snapshotLocalDb(db)).toEqual(before);
  expect(h.store.getState()).toEqual(shown);
});
