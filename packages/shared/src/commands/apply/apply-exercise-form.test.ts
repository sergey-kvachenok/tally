import { describe, expect, it } from 'vitest';

import { newSet } from '../../exercise/set-editor';
import { TABLE_NAME } from '../../model/row-change-tables';
import {
  createMemoryModel,
  fixedClock,
  makeArchivedGroup,
  makeCommand,
  makeExercise,
  makeExerciseForm,
  makeExerciseSet,
  makeOwnGroup,
  TEST_ID,
  testUuid,
} from '../../testing';
import { parseCommand } from '../command';
import { describeCommand } from '../describe/describe-command';
import { REFUSAL_REASON } from '../refusal';
import { COMMAND_KIND } from '../vocabulary';

const clock = fixedClock();
const EXERCISES = TABLE_NAME.Exercises;
const SETS = TABLE_NAME.ExerciseSets;
const FIRST = TEST_ID.ExerciseSet;
const SECOND = testUuid(71);
const THIRD = testUuid(72);

describe('CreateExercise', () => {
  const create = makeCommand(
    COMMAND_KIND.CreateExercise,
    makeExerciseForm({
      muscleGroup: 'chest',
      // The ids do not follow the order of the list.
      sets: [
        { ...newSet(SECOND), reps: 8 },
        { ...newSet(FIRST), reps: 6, isCustomized: true },
      ],
    }),
  );

  it('makes the exercise, with no workouts, and its sets in the order of the form', () => {
    const model = createMemoryModel();
    const result = model.execute(create, clock);
    expect(model.getExercise(TEST_ID.Exercise)).toMatchObject(
      makeExercise({ muscleGroup: 'chest' }),
    );
    expect(model.getExerciseSets(TEST_ID.Exercise)).toMatchObject([
      makeExerciseSet({ id: SECOND, position: 0, reps: 8 }),
      makeExerciseSet({ id: FIRST, position: 1, reps: 6, isCustomized: true }),
    ]);
    // Nothing is destroyed, so there is nothing to undo and no toast of its own.
    expect(result.ok && result.inverse).toBeUndefined();
    expect(describeCommand(create, model)).toBeNull();
  });

  it('refuses an exercise that is there', () => {
    const model = createMemoryModel({ [EXERCISES]: [makeExercise()] });
    expect(model.execute(create, clock)).toEqual({
      ok: false,
      refusal: REFUSAL_REASON.ExerciseExists,
    });
  });
});

describe('SaveExercise', () => {
  const save = makeCommand(
    COMMAND_KIND.SaveExercise,
    makeExerciseForm({ name: 'Жим', sets: [{ ...newSet(THIRD), reps: 5 }, newSet(FIRST)] }),
  );

  it('makes the exercise and its sets the form’s, and leaves other exercises', () => {
    const other = makeExerciseSet({ id: testUuid(99), exerciseId: testUuid(61) });
    const model = createMemoryModel({
      [EXERCISES]: [makeExercise({ note: 'Сиденье на 4' })],
      [SETS]: [makeExerciseSet({ reps: 8 }), makeExerciseSet({ id: SECOND, position: 1 }), other],
    });
    const result = model.execute(save, clock);
    expect(result.ok && result.inverse).toBeUndefined();
    expect(model.getExercise(TEST_ID.Exercise)).toMatchObject({
      name: 'Жим',
      note: null,
    });
    expect(model.getExerciseSets(TEST_ID.Exercise)).toMatchObject([
      { id: THIRD, position: 0, reps: 5 },
      { id: FIRST, position: 1, reps: null },
    ]);
    expect(model.rows(SETS, [SECOND, other.id])).toEqual([other]);
  });

  it('refuses an exercise that is not there', () => {
    expect(createMemoryModel().execute(save, clock)).toEqual({
      ok: false,
      refusal: REFUSAL_REASON.ExerciseNotFound,
    });
  });
});

describe('the group of an own exercise', () => {
  const OWN = { muscleGroup: null, ownGroupId: TEST_ID.OwnGroup };
  const inOwn = makeExerciseForm(OWN);
  const { sets, ...fields } = inOwn;
  const stored = {
    ...fields,
    sets: sets.map((set, position) => ({ ...set, position })),
    cards: [],
  };
  const EXERCISE = { [EXERCISES]: [makeExercise(OWN)] };
  const KNOWN = { [TABLE_NAME.OwnGroups]: [makeOwnGroup()] };
  const ARCHIVED = { ...KNOWN, [TABLE_NAME.ArchivedGroups]: [makeArchivedGroup()] };
  const create = makeCommand(COMMAND_KIND.CreateExercise, inOwn);
  const save = makeCommand(COMMAND_KIND.SaveExercise, inOwn);

  it('is an own group there is, not in the archive', () => {
    expect(createMemoryModel().execute(create, clock)).toEqual({
      ok: false,
      refusal: REFUSAL_REASON.GroupNotFound,
    });
    expect(createMemoryModel(ARCHIVED).execute(create, clock)).toEqual({
      ok: false,
      refusal: REFUSAL_REASON.GroupArchived,
    });
    const model = createMemoryModel(KNOWN);
    expect(model.execute(create, clock).ok).toBe(true);
    expect(model.rows(EXERCISES)).toMatchObject([OWN]);
  });

  it('in the archive lets nothing change the exercise, nor another one come into it', () => {
    const refused = { ok: false, refusal: REFUSAL_REASON.GroupArchived };
    const model = createMemoryModel({ ...ARCHIVED, ...EXERCISE });
    const away = makeCommand(COMMAND_KIND.SaveExercise, makeExerciseForm());
    const remove = makeCommand(COMMAND_KIND.DeleteExercise, { id: TEST_ID.Exercise });
    for (const command of [save, away, remove]) {
      expect(model.execute(command, clock)).toEqual(refused);
    }
    const outside = createMemoryModel({ ...ARCHIVED, [EXERCISES]: [makeExercise()] });
    expect(outside.execute(save, clock)).toEqual(refused);
  });

  it('does not stop the «Отменить» of a delete made before it was archived', () => {
    const model = createMemoryModel(ARCHIVED);
    const restore = makeCommand(COMMAND_KIND.RestoreExercise, stored);
    expect(model.execute(restore, clock).ok).toBe(true);
    expect(model.rows(EXERCISES)).toMatchObject([OWN]);
  });

  it('is one', () => {
    const both = { ...inOwn, muscleGroup: 'chest' } as const;
    expect(parseCommand(makeCommand(COMMAND_KIND.CreateExercise, both)).ok).toBe(false);
  });
});
