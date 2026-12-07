import { describe, expect, it } from 'vitest';

import {
  createMemoryModel,
  createWorkoutModel,
  fixedClock,
  makeCommand,
  makeSet,
  makeUserExercise,
  refusalOf,
  roundTrip,
  TEST_ID,
  TEST_SET_REF as ref,
  testIsoAt,
  testUuid,
  upsertExercisePayload,
} from '../../testing';
import {
  EXERCISE_NAME_MAX_LENGTH,
  OWN_EXERCISE_NAME_MAX_LENGTH,
  userExerciseSchema,
} from '../../model';
import { parseCommand } from '../command';
import { REFUSAL_REASON } from '../refusal';
import { COMMAND_KIND } from '../vocabulary';
import { applyCommand } from './apply-command';

const K = COMMAND_KIND;
const clock = fixedClock();
const NEW_EXERCISE = testUuid(32);
const CATALOG = testUuid(90);

describe('UpsertExercise', () => {
  it('creates an own exercise from the search sheet; no undo, it is not destructive', () => {
    const model = createMemoryModel();
    const result = model.execute(
      makeCommand(K.UpsertExercise, upsertExercisePayload(NEW_EXERCISE)),
      clock,
    );
    expect(result.ok && result.inverse).toBeUndefined();
    expect(model.getExercise(NEW_EXERCISE)).toMatchObject({ name: 'Leg press', hidden: false });
  });

  it('changes the step and unit of an exercise; undo restores them', () => {
    const model = createMemoryModel({ user_exercises: [makeUserExercise()] });
    const edit = upsertExercisePayload(TEST_ID.Exercise, {
      name: 'Bench press',
      stepKg: 1,
      displayUnit: 'lb',
    });
    const trip = roundTrip(model, makeCommand(K.UpsertExercise, edit), clock);
    expect(trip.after).toEqual(trip.before);
  });

  it('an own name is at most 60 characters (rows stored before keep up to 80)', () => {
    const named = (length: number) =>
      makeCommand(K.UpsertExercise, {
        ...upsertExercisePayload(NEW_EXERCISE),
        name: 'я'.repeat(length),
      });
    expect(parseCommand(named(OWN_EXERCISE_NAME_MAX_LENGTH)).ok).toBe(true);
    expect(parseCommand(named(OWN_EXERCISE_NAME_MAX_LENGTH + 1)).ok).toBe(false);
    const stored = makeUserExercise({ name: 'я'.repeat(EXERCISE_NAME_MAX_LENGTH) });
    expect(userExerciseSchema.safeParse(stored).success).toBe(true);
  });

  it('refuses a changed catalog link and an unknown catalog exercise', () => {
    const touched = makeUserExercise({ catalogId: CATALOG, name: null });
    const model = createMemoryModel({ user_exercises: [touched] }, TEST_ID.User, [CATALOG]);
    const relink = upsertExercisePayload(TEST_ID.Exercise, { catalogId: null });
    expect(refusalOf(applyCommand(model, makeCommand(K.UpsertExercise, relink), clock))).toBe(
      REFUSAL_REASON.ExerciseCatalogChanged,
    );
    const unknown = upsertExercisePayload(NEW_EXERCISE, { catalogId: testUuid(91), name: null });
    expect(refusalOf(applyCommand(model, makeCommand(K.UpsertExercise, unknown), clock))).toBe(
      REFUSAL_REASON.CatalogExerciseNotFound,
    );
  });
});

describe('ActivateRow and SetDraft (local)', () => {
  const S2 = testUuid(41);
  const model = () => createWorkoutModel([makeSet(), makeSet({ id: S2, setNo: 2 })]);

  it('the draft keeps the active row and typed values; another row starts empty', () => {
    const m = model();
    m.execute(makeCommand(K.ActivateRow, ref), clock);
    m.execute(makeCommand(K.SetDraft, { ...ref, weightKg: 102.5 }), clock);
    m.execute(makeCommand(K.SetDraft, { ...ref, reps: 8 }), clock);
    expect(m.getWorkoutDraft(TEST_ID.Workout)).toMatchObject({
      setId: TEST_ID.Set,
      weightKg: 102.5,
      reps: 8,
    });
    m.execute(makeCommand(K.ActivateRow, ref), clock);
    expect(m.getWorkoutDraft(TEST_ID.Workout)?.reps).toBe(8);
    const result = m.execute(makeCommand(K.ActivateRow, { ...ref, setId: S2 }), clock);
    expect(result.ok && result.inverse).toBeUndefined();
    expect(m.getWorkoutDraft(TEST_ID.Workout)).toMatchObject({
      setId: S2,
      weightKg: null,
      reps: null,
    });
  });

  it('refuses a row of a finished workout and an unknown set', () => {
    const finished = createWorkoutModel([makeSet()], testIsoAt(3600));
    expect(refusalOf(applyCommand(finished, makeCommand(K.ActivateRow, ref), clock))).toBe(
      REFUSAL_REASON.WorkoutFinished,
    );
    const unknown = makeCommand(K.SetDraft, { ...ref, setId: testUuid(49), reps: 5 });
    expect(refusalOf(applyCommand(model(), unknown, clock))).toBe(REFUSAL_REASON.SetNotFound);
  });
});
