import { describe, expect, it } from 'vitest';

import {
  createWorkoutModel,
  fixedClock,
  makeCommand,
  makeDoneSet,
  makeNote,
  makeSet,
  makeUserExercise,
  refusalOf,
  replacementCard,
  roundTrip,
  TEST_ID,
  TEST_SET_REF as ref,
  testIsoAt,
  testUuid,
} from '../../testing';
import { REFUSAL_REASON } from '../refusal';
import { COMMAND_KIND } from '../vocabulary';
import { applyCommand } from './apply-command';
import { deletedRowsOf } from './deleted-rows';

// What the commands that remove or log rows take along: notes and the active-row draft,
// history replace, and the rows a command deletes on the server.

const K = COMMAND_KIND;
const clock = fixedClock();
const S2 = testUuid(41);
const OTHER = testUuid(31);

/** A running workout, card C with sets 1 and 2, a workout note and a draft on set 1. */
const withDraft = (sets = [makeSet(), makeSet({ id: S2, setNo: 2 })]) => {
  const m = createWorkoutModel(sets);
  m.commit([
    { table: 'notes', op: 'upsert', id: TEST_ID.Note, row: makeNote(), clientTs: testIsoAt(0) },
    {
      table: 'user_exercises',
      op: 'upsert',
      id: OTHER,
      row: makeUserExercise({ id: OTHER }),
      clientTs: testIsoAt(0),
    },
  ]);
  m.execute(makeCommand(K.SetDraft, { ...ref, weightKg: 100, reps: 5 }), clock);
  return m;
};
const logSet = makeCommand(K.LogSet, {
  ...ref,
  weightKg: 100,
  reps: 5,
  seconds: null,
  distanceM: null,
  rpe: null,
  inputUnit: 'kg',
  inputValue: 100,
  plannedRestSec: null,
  actualRestSec: null,
  doneAt: testIsoAt(60),
});

describe('the active-row draft is cleared with its row', () => {
  it('LogSet, DeleteSet, RemoveExercise and DiscardWorkout delete the draft on their row', () => {
    for (const command of [
      logSet,
      makeCommand(K.DeleteSet, ref),
      makeCommand(K.RemoveExercise, { workoutExerciseId: TEST_ID.Card }),
      makeCommand(K.DiscardWorkout, { workoutId: TEST_ID.Workout }),
    ]) {
      const m = withDraft();
      expect(m.execute(command, clock).ok, command.kind).toBe(true);
      expect(m.getWorkoutDraft(TEST_ID.Workout), command.kind).toBeNull();
    }
  });

  it('a command on another row keeps the draft', () => {
    const m = withDraft();
    m.execute(makeCommand(K.DeleteSet, { ...ref, setId: S2 }), clock);
    expect(m.getWorkoutDraft(TEST_ID.Workout)?.weightKg).toBe(100);
  });
});

describe('DiscardWorkout', () => {
  it('deletes the workout notes too', () => {
    const m = withDraft();
    m.execute(makeCommand(K.DiscardWorkout, { workoutId: TEST_ID.Workout }), clock);
    expect(m.getNote(TEST_ID.Note)).toBeNull();
    expect(m.domainState().notes).toEqual([]);
  });
});

describe('ReplaceExercise in a finished workout', () => {
  const NEW_CARD = testUuid(25);
  const replace = () =>
    makeCommand(K.ReplaceExercise, {
      workoutExerciseId: TEST_ID.Card,
      card: replacementCard(NEW_CARD, OTHER),
    });

  it('the new card takes the done sets and the exercise changes; undo restores it', () => {
    const m = createWorkoutModel([makeDoneSet()], testIsoAt(3600));
    m.commit([
      {
        table: 'user_exercises',
        op: 'upsert',
        id: OTHER,
        row: makeUserExercise({ id: OTHER }),
        clientTs: testIsoAt(0),
      },
    ]);
    const trip = roundTrip(m, replace(), clock);
    expect(trip.after).toEqual(trip.before);
    m.execute(
      makeCommand(K.ReplaceExercise, replace().payload, { clientTs: testIsoAt(10) }),
      clock,
    );
    expect(m.getWorkoutExercise(NEW_CARD)?.exerciseId).toBe(OTHER);
    expect(m.getSetsOfExercise(NEW_CARD).map((s) => s.status)).toEqual(['done']);
  });

  it('a running workout still never replaces done sets', () => {
    const m = createWorkoutModel([makeDoneSet()]);
    m.commit([
      {
        table: 'user_exercises',
        op: 'upsert',
        id: OTHER,
        row: makeUserExercise({ id: OTHER }),
        clientTs: testIsoAt(0),
      },
    ]);
    expect(refusalOf(applyCommand(m, replace(), clock))).toBe(
      REFUSAL_REASON.WorkoutExerciseHasDoneSets,
    );
  });
});

describe('deletedRowsOf', () => {
  it('names the rows a command deletes on the server, from the payload and the model', () => {
    const m = withDraft();
    const remove = makeCommand(K.RemoveExercise, { workoutExerciseId: TEST_ID.Card });
    expect(deletedRowsOf(m, remove)).toEqual([
      { table: 'workout_exercises', id: TEST_ID.Card },
      { table: 'sets', id: TEST_ID.Set },
      { table: 'sets', id: S2 },
    ]);
    const discard = makeCommand(K.DiscardWorkout, { workoutId: TEST_ID.Workout });
    expect(deletedRowsOf(m, discard)).toHaveLength(5);
    expect(deletedRowsOf(m, logSet)).toEqual([]);
  });
});
