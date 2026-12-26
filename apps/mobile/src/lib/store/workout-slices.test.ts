import { COMMAND_KIND, type ImplementedKind } from '@tally/shared/commands';
import {
  chosenOwnStep,
  chosenStep,
  EMPTY_SET_VALUES,
  newSet,
  weightIn,
} from '@tally/shared/exercise';
import { namedExerciseOf, TABLE_NAME } from '@tally/shared/model';
import { isDone } from '@tally/shared/workout';
import {
  DEADLIFT,
  makeCatalog,
  makeExerciseForm,
  SQUAT,
  TEST_DAY,
  TEST_ID,
  TEST_NOW,
  testUuid,
} from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { storeShippedCatalog } from '../db/catalog-store';
import { createSqliteReadModel } from '../db/sqlite-read-model';
import { countingDb } from '../db/testing/counting-db';
import { createDispatchGroup } from './dispatch-group';
import type { DispatchInput } from './dispatch-types';
import { projectInto } from './store-writes';
import { createHarness, type Harness, openSettingsDb } from './testing/harness';
import { expectProjected, seededPick } from './testing/projected';

const EXERCISES = [testUuid(160), testUuid(161)] as const;
const SLUGS = [SQUAT.slug, DEADLIFT.slug] as const;

/** An app with two own exercises, two of the catalog and a running workout. */
const running = (db = openSettingsDb()) => {
  storeShippedCatalog(db, makeCatalog(1, SQUAT, DEADLIFT));
  const h = createHarness(db);
  projectInto(h.store, createSqliteReadModel(db));
  const run = <K extends ImplementedKind>(kind: K, payload: DispatchInput<K>['payload']) => {
    const result = h.dispatch({ kind, payload });
    if (!result.ok) throw new Error(`not applied: ${JSON.stringify(result)}`);
    return result;
  };
  for (const [n, id] of EXERCISES.entries()) {
    const sets = [newSet(testUuid(170 + n))];
    run(COMMAND_KIND.CreateExercise, makeExerciseForm({ id, name: `Жим ${String(n)}`, sets }));
  }
  run(COMMAND_KIND.StartWorkout, { id: TEST_ID.Workout, startedAt: TEST_NOW, localDay: TEST_DAY });
  const filled = (n: number, sets: number) =>
    Array.from({ length: sets }, (_, at) => ({
      id: testUuid(n + 1 + at),
      ...EMPTY_SET_VALUES,
      ...weightIn(60, 'kg'),
      reps: 5,
    }));
  /** A card with its sets, the ids of all from `n`. */
  const add = (n: number, exercise: string, sets: number) => {
    const isOwn = !SLUGS.some((slug) => slug === exercise);
    run(COMMAND_KIND.AddWorkoutExercise, {
      id: testUuid(n),
      workoutId: TEST_ID.Workout,
      ...namedExerciseOf(exercise, isOwn),
      sets: filled(n, sets),
    });
  };
  const group = createDispatchGroup({ ...h, report: () => undefined });
  /** An exercise created and added in one gesture, its ids from `n` too; whether it was. */
  const create = (n: number, sets: number, workoutId: string = TEST_ID.Workout): boolean => {
    const id = testUuid(n + 5_000_000);
    const inForm = filled(n + 5_000_000, sets).map((set) => ({ ...newSet(set.id), ...set }));
    const results = group(
      [
        { kind: COMMAND_KIND.CreateExercise, payload: makeExerciseForm({ id, sets: inForm }) },
        {
          kind: COMMAND_KIND.AddWorkoutExercise,
          payload: {
            id: testUuid(n),
            workoutId,
            ...namedExerciseOf(id, true),
            sets: filled(n, sets),
          },
        },
      ],
      { undoable: false },
    );
    return results.every(({ ok }) => ok);
  };
  return { ...h, run, add, create };
};

describe('the workout in the store', () => {
  it.each([1, 2, 3])('point updates give what the full projection does (seed %i)', (seed) => {
    const h = running();
    const pick = seededPick(seed);
    const any = <T>(of: readonly T[]): T | undefined => of[pick(Math.max(of.length, 1))];
    const stored = () => Object.values(h.store.getState().workoutSets);
    /** The sets of each card stand at 0..n-1, as the database has them. */
    const places = () =>
      Object.values(h.store.getState().workoutSetIds).map((ids) =>
        ids.map((id) => h.store.getState().workoutSets[id]?.position),
      );
    let undo: ReturnType<typeof h.run>['inverse'] = null;
    for (let step = 0; step < 80; step += 1) {
      const n = 10_000 + step * 10;
      const set = any(stored());
      const toDo = any(stored().filter((one) => !isDone(one)));
      const beside = any(
        stored().filter(
          ({ workoutExerciseId: card }) => h.store.getState().workoutSetIds[card]?.length !== 1,
        ),
      );
      const exercises = Object.keys(h.store.getState().exercises);
      const gesture = pick(14);
      if (undo !== null && gesture < 3) {
        expect(h.dispatch(undo, { undoable: false }).ok).toBe(true);
        undo = null;
      } else if (gesture === 0 && exercises.length > 0) {
        undo = h.run(COMMAND_KIND.DeleteExercise, { id: exercises[0] ?? '' }).inverse;
      } else if (gesture < 3 || set === undefined) {
        const offered = [...exercises, ...SLUGS];
        h.add(n, offered[pick(offered.length)] ?? '', 1 + pick(3));
      } else if (gesture < 5 && toDo !== undefined) {
        h.run(COMMAND_KIND.CompleteWorkoutSet, { id: toDo.id, doneAt: TEST_NOW });
      } else if (gesture < 7) {
        const card = set.workoutExerciseId;
        h.run(COMMAND_KIND.AddWorkoutSet, { id: testUuid(n), workoutExerciseId: card });
      } else if (gesture < 9 && beside !== undefined) {
        undo = h.run(COMMAND_KIND.DeleteWorkoutSet, { id: beside.id }).inverse;
      } else if (gesture === 9) {
        const change = pick(2) === 0 ? chosenStep(1) : chosenOwnStep(1 + pick(9));
        h.run(COMMAND_KIND.ChangeWorkoutWeightStep, { id: set.workoutExerciseId, change });
      } else if (gesture < 12) {
        h.run(COMMAND_KIND.EditWorkoutSet, { id: set.id, weight: 5 * pick(20) });
      } else {
        // Of a workout there is not, nothing is left of the exercise either.
        const isThere = pick(3) > 0;
        const sets = 1 + pick(3);
        expect(h.create(n, sets, isThere ? TEST_ID.Workout : testUuid(299))).toBe(isThere);
        if (!isThere) expect(Object.keys(h.store.getState().exercises)).toEqual(exercises);
      }
      expectProjected(h);
      for (const card of places()) expect(card).toEqual([...card.keys()]);
    }
  });

  it('a set changed or done leaves the objects of the other cards and sets', () => {
    const h = running();
    h.add(300, EXERCISES[0], 2);
    h.add(310, SQUAT.slug, 2);
    const before = h.store.getState();
    h.run(COMMAND_KIND.EditWorkoutSet, { id: testUuid(301), weight: 70 });
    h.run(COMMAND_KIND.CompleteWorkoutSet, { id: testUuid(301), doneAt: TEST_NOW });
    const after = h.store.getState();
    expect(after.workoutSets[testUuid(301)]).toMatchObject({ weight: 70, doneAt: TEST_NOW });
    for (const n of [302, 311, 312]) {
      expect(after.workoutSets[testUuid(n)]).toBe(before.workoutSets[testUuid(n)]);
    }
    expect(after.workouts).toBe(before.workouts);
    expect(after.workoutExercises).toBe(before.workoutExercises);
    for (const card of [300, 310]) {
      expect(after.workoutSetIds[testUuid(card)]).toBe(before.workoutSetIds[testUuid(card)]);
    }
    expect(after.exercises).toBe(before.exercises);
  });

  it('every gesture runs the same few statements, however many the cards', () => {
    const statementsWith = (cards: number) => {
      const db = countingDb(openSettingsDb());
      const h = running(db);
      for (let card = 0; card < cards; card += 1) h.add(1_000 + card * 10, SQUAT.slug, 3);
      const counted = (gesture: () => void) => {
        db.reset();
        gesture();
        return db.byOp();
      };
      const id = testUuid(1_001);
      return {
        add: counted(() => {
          h.add(5_000, DEADLIFT.slug, 3);
        }),
        edit: counted(() => h.run(COMMAND_KIND.EditWorkoutSet, { id, weight: 70 })),
        complete: counted(() => h.run(COMMAND_KIND.CompleteWorkoutSet, { id, doneAt: TEST_NOW })),
        correct: counted(() => h.run(COMMAND_KIND.EditWorkoutSet, { id, reps: 4 })),
        addSet: counted(() =>
          h.run(COMMAND_KIND.AddWorkoutSet, {
            id: testUuid(6_000),
            workoutExerciseId: testUuid(1_000),
          }),
        ),
        step: counted(() =>
          h.run(COMMAND_KIND.ChangeWorkoutWeightStep, {
            id: testUuid(1_000),
            change: chosenStep(1),
          }),
        ),
      };
    };
    const few = statementsWith(1);
    expect(statementsWith(20)).toEqual(few);
    const { WorkoutExercises, WorkoutSets } = TABLE_NAME;
    expect(few).toMatchObject({
      add: { [`insert ${WorkoutExercises}`]: 1, [`insert ${WorkoutSets}`]: 1 },
      edit: { [`insert ${WorkoutSets}`]: 1 },
      complete: { [`insert ${WorkoutSets}`]: 1 },
      correct: { [`insert ${WorkoutSets}`]: 1 },
      addSet: { [`insert ${WorkoutSets}`]: 1 },
      step: { [`insert ${WorkoutExercises}`]: 1 },
    });
    expect(few.addSet).not.toHaveProperty(`insert ${WorkoutExercises}`);
    expect(few.edit).not.toHaveProperty(`insert ${WorkoutExercises}`);
  });

  it.each([
    [1, 1],
    [20, 20],
  ])(
    'the statements of a «Готово» that fills the others, a delete and its «Отменить» are under a ceiling (%i cards, %i sets)',
    (cards, sets) => {
      const db = countingDb(openSettingsDb());
      const h = running(db);
      const cardsShown = () => Object.keys(h.store.getState().workoutExercises).length;
      for (let card = 0; card < cards; card += 1) h.add(1_000 + card * 10, EXERCISES[0], 3);
      h.add(5_000, SQUAT.slug, sets);
      for (let at = 0; at < sets; at += 1) {
        h.run(COMMAND_KIND.EditWorkoutSet, { id: testUuid(5_001 + at), weight: null });
      }

      h.run(COMMAND_KIND.EditWorkoutSet, { id: testUuid(5_001), weight: 70 });

      db.reset();
      h.run(COMMAND_KIND.CompleteWorkoutSet, { id: testUuid(5_001), doneAt: TEST_NOW });
      expect(db.statements()).toBeLessThanOrEqual(15);
      const filled = Object.values(h.store.getState().workoutSets).filter((s) => s.weight === 70);
      expect(filled).toHaveLength(sets);
      expectProjected(h);

      db.reset();
      const { inverse } = h.run(COMMAND_KIND.DeleteExercise, { id: EXERCISES[0] });
      expect(db.statements()).toBeLessThanOrEqual(29);
      expect(cardsShown()).toBe(1);

      if (inverse === null) throw new Error('the delete has no «Отменить»');
      db.reset();
      expect(h.dispatch(inverse, { undoable: false }).ok).toBe(true);
      expect(db.statements()).toBeLessThanOrEqual(23);
      expect(cardsShown()).toBe(cards + 1);
    },
  );

  it.each([
    [1, 1],
    [20, 50],
  ])('an exercise created and added is under a ceiling (%i cards, %i sets)', (cards, sets) => {
    const db = countingDb(openSettingsDb());
    const h = running(db);
    for (let card = 0; card < cards; card += 1) h.add(1_000 + card * 10, SQUAT.slug, 3);
    let notified = 0;
    h.store.subscribe(() => {
      notified += 1;
    });
    db.reset();
    expect(h.create(5_000, sets)).toBe(true);
    expect(db.statements()).toBeLessThanOrEqual(30);
    expect(notified).toBe(1);
    expect(h.store.getState().workoutSetIds[testUuid(5_000)]).toHaveLength(sets);
    expectProjected(h);
  });

  it.each([
    [1, 2],
    [20, 50],
  ])(
    'a set deleted from the front and its «Отменить» are under a ceiling (%i cards, %i sets)',
    (cards, sets) => {
      const db = countingDb(openSettingsDb());
      const h = running(db);
      for (let card = 0; card < cards; card += 1) h.add(1_000 + card * 10, DEADLIFT.slug, 3);
      h.add(5_000, SQUAT.slug, sets);
      const before = h.store.getState().workoutSetIds[testUuid(5_000)];

      db.reset();
      const { inverse } = h.run(COMMAND_KIND.DeleteWorkoutSet, { id: testUuid(5_001) });
      expect(db.statements()).toBeLessThanOrEqual(10);
      expectProjected(h);

      if (inverse === null) throw new Error('the delete has no «Отменить»');
      db.reset();
      expect(h.dispatch(inverse, { undoable: false }).ok).toBe(true);
      expect(db.statements()).toBeLessThanOrEqual(9);
      expectProjected(h);
      expect(h.store.getState().workoutSetIds[testUuid(5_000)]).toEqual(before);
    },
  );

  it('refuses a second running workout, and keeps the first', () => {
    const h: Harness = running();
    const payload = { id: testUuid(299), startedAt: TEST_NOW, localDay: TEST_DAY };
    expect(h.dispatch({ kind: COMMAND_KIND.StartWorkout, payload })).toMatchObject({
      ok: false,
      refusal: 'active_workout_exists',
    });
    expect(Object.keys(h.store.getState().workouts)).toEqual([TEST_ID.Workout]);
  });
});
