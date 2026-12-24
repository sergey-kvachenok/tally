import { COMMAND_KIND, COMMAND_SOURCE } from '@tally/shared/commands';
import { NO_CATALOG_EDITS, TABLE_NAME } from '@tally/shared/model';
import { hasCatalogEdits, newSet } from '@tally/shared/exercise';
import {
  DEADLIFT,
  makeCatalog,
  makeExerciseForm,
  SQUAT,
  TEST_ID,
  testUuid,
} from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { storeShippedCatalog } from '../db/catalog-store';
import { countingDb } from '../db/testing/counting-db';
import { createSqliteReadModel } from '../db/sqlite-read-model';
import { type AppState, EMPTY_PROJECTION, type Projection } from './app-state';
import { projectModel } from './project-model';
import { projectInto } from './store-writes';
import { createHarness, openSettingsDb, settingsInput } from './testing/harness';

const source = COMMAND_SOURCE.Ui;
const input = (
  kind: typeof COMMAND_KIND.CreateExercise | typeof COMMAND_KIND.SaveExercise,
  payload: ReturnType<typeof makeExerciseForm>,
) => ({ kind, source, payload });

const EXERCISES = [testUuid(160), testUuid(161), testUuid(162)];
/** Ten sets of its own for each exercise, by their number. */
const setId = (exercise: number, n: number): string => testUuid(200 + exercise * 10 + n);

/** Every slice of the projection, without the state of the sync. */
const projectionOf = (state: AppState): object =>
  Object.fromEntries(
    (Object.keys(EMPTY_PROJECTION) as (keyof Projection)[]).map((slice) => [slice, state[slice]]),
  );

describe('the exercises in the store', () => {
  // The approved comparison of the point updates with the full projection (decisions/
  // deliberate-twins.md, "Store projection"), over gestures a fixed seed picks.
  it.each([1, 2, 3, 4])('point updates give what the full projection does (seed %i)', (seed) => {
    const h = createHarness();
    storeShippedCatalog(h.db, makeCatalog(1, SQUAT, DEADLIFT));
    projectInto(h.store, createSqliteReadModel(h.db, TEST_ID.User));
    let state = seed;
    /** The next number below `n` of a Lehmer generator. */
    const pick = (n: number): number => (state = (state * 48_271) % 2_147_483_647) % n;
    for (let step = 0; step < 40; step += 1) {
      const exercise = pick(EXERCISES.length);
      const id = EXERCISES[exercise] ?? '';
      const before = h.store.getState();
      const sets = Array.from({ length: 10 }, (_, n) => n)
        .filter(() => pick(3) === 0)
        .map((n) => ({ n, place: pick(100) }))
        .sort((a, b) => a.place - b.place)
        .map(({ n }) => ({ ...newSet(setId(exercise, n)), reps: 1 + pick(3) }));
      const form = makeExerciseForm({
        id,
        name: `Упражнение ${String(pick(5))}`,
        sets: sets.length > 0 ? sets : [newSet(setId(exercise, 0))],
      });
      /** Edits of a catalog exercise with the same sets, or their reset. */
      const changeCatalog = () => {
        const exerciseSlug = [SQUAT.slug, DEADLIFT.slug][pick(2)] ?? '';
        const archived = Object.values(before.archivedExercises).some(
          (inArchive) => inArchive.exerciseSlug === exerciseSlug,
        );
        const row = Object.values(before.exerciseEdits).find(
          (edits) => edits.exerciseSlug === exerciseSlug,
        );
        if (!archived && row !== undefined && hasCatalogEdits(row, []) && pick(2) === 0) {
          const payload = { exerciseSlug };
          return h.dispatch({ kind: COMMAND_KIND.ResetCatalogExercise, source, payload });
        }
        if (archived) {
          const kind = COMMAND_KIND.UnarchiveCatalogExercise;
          return h.dispatch({ kind, source, payload: { exerciseSlug } });
        }
        if (pick(3) === 0) {
          const kind = COMMAND_KIND.ArchiveCatalogExercise;
          return h.dispatch({ kind, source, payload: { id: testUuid(600 + step), exerciseSlug } });
        }
        const payload = {
          ...NO_CATALOG_EDITS,
          id: testUuid(500 + step),
          exerciseSlug,
          note: `Заметка ${String(pick(5))}`,
          sets: Array.from({ length: pick(4) }, (_, n) => ({
            ...newSet(
              testUuid((exerciseSlug === SQUAT.slug ? 700 : 750) + ((n * 7 + pick(3)) % 21)),
            ),
            reps: 1 + n,
          })),
        };
        return h.dispatch({ kind: COMMAND_KIND.SaveCatalogExercise, source, payload });
      };
      const kind = id in before.exercises ? COMMAND_KIND.SaveExercise : COMMAND_KIND.CreateExercise;
      /** Deletes the exercise when it is there; else its form makes it. */
      const removeOrMake = () =>
        id in before.exercises
          ? h.dispatch({ kind: COMMAND_KIND.DeleteExercise, source, payload: { id } })
          : h.dispatch(input(kind, form));
      const gestures = [
        removeOrMake,
        () => h.dispatch(settingsInput({ defaultRestSec: 15 * (1 + pick(9)) })),
        changeCatalog,
        changeCatalog,
        () => h.dispatch(input(kind, form)),
        () => h.dispatch(input(kind, form)),
      ];
      const result = (gestures[pick(gestures.length)] ?? changeCatalog)();
      expect(result.ok).toBe(true);
      const model = createSqliteReadModel(h.db, TEST_ID.User);
      expect(projectionOf(h.store.getState())).toEqual(projectModel(model, EMPTY_PROJECTION));
    }
  });

  it('a change of one exercise leaves the objects of the others, and the settings none of them', () => {
    const h = createHarness();
    const form = (exercise: number, name: string) =>
      makeExerciseForm({
        id: EXERCISES[exercise] ?? '',
        name,
        sets: [newSet(setId(exercise, 0)), newSet(setId(exercise, 1))],
      });
    h.dispatch(input(COMMAND_KIND.CreateExercise, form(0, 'Жим')));
    h.dispatch(input(COMMAND_KIND.CreateExercise, form(1, 'Тяга')));
    const before = h.store.getState();
    h.dispatch(input(COMMAND_KIND.SaveExercise, form(1, 'Тяга блока')));
    const after = h.store.getState();
    const [first, second] = EXERCISES as [string, string];
    expect(after.exercises[second]?.name).toBe('Тяга блока');
    expect(after.exercises[first]).toBe(before.exercises[first]);
    expect(after.exerciseSets[setId(0, 0)]).toBe(before.exerciseSets[setId(0, 0)]);
    expect(after.exerciseSetIds[second]).toBe(before.exerciseSetIds[second]);
    // A delete takes the rows of its exercise out of every slice, and leaves the others' objects.
    const payload = { id: second };
    h.dispatch({ kind: COMMAND_KIND.DeleteExercise, source, payload });
    const { exercises, exerciseSets, exerciseSetIds } = h.store.getState();
    expect([Object.keys(exercises), Object.keys(exerciseSetIds)]).toEqual([[first], [first]]);
    expect(Object.keys(exerciseSets)).toEqual([setId(0, 0), setId(0, 1)]);
    expect(exercises[first]).toBe(before.exercises[first]);
    h.dispatch(settingsInput({ theme: 'night' }));
    expect(h.store.getState().exercises).toBe(exercises);
    expect(h.store.getState().exerciseSets).toBe(exerciseSets);
  });

  it('a delete and its «Отменить» run the same few statements, however many the sets', () => {
    const db = countingDb(openSettingsDb());
    const h = createHarness(db);
    const statementsOf = (count: number) => {
      const sets = Array.from({ length: count }, (_, n) => newSet(testUuid(300 + n)));
      const form = makeExerciseForm({ sets });
      expect(h.dispatch(input(COMMAND_KIND.CreateExercise, form)).ok).toBe(true);
      const payload = { id: form.id };
      db.reset();
      const removed = h.dispatch({ kind: COMMAND_KIND.DeleteExercise, source, payload });
      const deleting = db.byOp();
      if (!removed.ok || removed.inverse === null) throw new Error('no «Отменить»');
      db.reset();
      expect(h.dispatch({ ...removed.inverse, source }, { undoable: false }).ok).toBe(true);
      const restoring = db.byOp();
      expect(h.store.getState().exerciseSetIds[form.id]).toHaveLength(count);
      h.dispatch({ kind: COMMAND_KIND.DeleteExercise, source, payload });
      return { deleting, restoring };
    };
    const few = statementsOf(2);
    expect(statementsOf(40)).toEqual(few);
    expect(few).toMatchObject({
      deleting: {
        // Describe and apply share one read; then the writer's, the point update's.
        [`select ${TABLE_NAME.Exercises}`]: 3,
        [`select ${TABLE_NAME.ExerciseSets}`]: 3,
        [`delete ${TABLE_NAME.Exercises}`]: 1,
        [`delete ${TABLE_NAME.ExerciseSets}`]: 1,
      },
      restoring: {
        [`select ${TABLE_NAME.Exercises}`]: 3,
        [`insert ${TABLE_NAME.Exercises}`]: 1,
        [`insert ${TABLE_NAME.ExerciseSets}`]: 1,
      },
    });
  });

  it('a save reads and writes each table in the same few statements, however many the sets', () => {
    const db = countingDb(openSettingsDb());
    const h = createHarness(db);
    const statementsOf = (count: number) => {
      const sets = Array.from({ length: count }, (_, n) => newSet(testUuid(300 + count * 50 + n)));
      db.reset();
      expect(h.dispatch(input(COMMAND_KIND.SaveExercise, makeExerciseForm({ sets }))).ok).toBe(
        true,
      );
      return db.byOp();
    };
    h.dispatch(input(COMMAND_KIND.CreateExercise, makeExerciseForm()));
    const few = statementsOf(2);
    expect(statementsOf(40)).toEqual(few);
    expect(few).toMatchObject({
      // The applier's read, the writer's, the point update's.
      [`select ${TABLE_NAME.Exercises}`]: 3,
      [`select ${TABLE_NAME.ExerciseSets}`]: 3,
      [`insert ${TABLE_NAME.Exercises}`]: 1,
      [`insert ${TABLE_NAME.ExerciseSets}`]: 1,
      [`delete ${TABLE_NAME.ExerciseSets}`]: 1,
    });
  });
});
