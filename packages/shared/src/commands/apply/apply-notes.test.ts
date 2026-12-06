import { describe, expect, it } from 'vitest';

import {
  createMemoryModel,
  fixedClock,
  makeCommand,
  makeNote,
  makeWorkout,
  makeWorkoutExercise,
  refusalOf,
  roundTrip,
  TEST_ID,
  testIsoAt,
  testUuid,
} from '../../testing';
import type { Command } from '../command';
import { REFUSAL_REASON } from '../refusal';
import { COMMAND_KIND } from '../vocabulary';
import { applyCommand } from './apply-command';
import type { ReadModel } from './read-model';

const K = COMMAND_KIND;
const clock = fixedClock();
const OTHER_WORKOUT = testUuid(11);
const finishedAt = testIsoAt(3600);

const model = (notes = [makeNote()], finished = false) =>
  createMemoryModel({
    workouts: [
      makeWorkout(finished ? { finishedAt, finishKind: 'manual' } : {}),
      makeWorkout({ id: OTHER_WORKOUT, finishedAt, finishKind: 'manual' }),
    ],
    workout_exercises: [makeWorkoutExercise()],
    notes,
  });
const refuses = (m: ReadModel, command: Command) => refusalOf(applyCommand(m, command, clock));

const cardNote = {
  noteId: testUuid(71),
  workoutId: TEST_ID.Workout,
  workoutExerciseId: TEST_ID.Card,
  text: 'Seat on 4',
};

describe('AddNote, EditNote, DeleteNote', () => {
  it('adds a card note; undo deletes it', () => {
    const trip = roundTrip(model(), makeCommand(K.AddNote, cardNote), clock);
    expect(trip.result.ok && trip.result.inverse?.kind).toBe(K.DeleteNote);
    expect(trip.after).toEqual(trip.before);
  });

  it('edits the text; undo restores it', () => {
    const edit = makeCommand(K.EditNote, { noteId: TEST_ID.Note, text: 'Felt heavy' });
    const trip = roundTrip(model(), edit, clock);
    expect(trip.after).toEqual(trip.before);
  });

  it('deletes a note; undo brings the whole note back', () => {
    const trip = roundTrip(model(), makeCommand(K.DeleteNote, { noteId: TEST_ID.Note }), clock);
    expect(trip.result.ok && trip.result.inverse?.kind).toBe(K.AddNote);
    expect(trip.after).toEqual(trip.before);
  });

  it('refuses a taken slot, a taken id, a card of another workout and unknown notes', () => {
    const workoutNote = { ...cardNote, workoutExerciseId: null };
    expect(refuses(model(), makeCommand(K.AddNote, workoutNote))).toBe(
      REFUSAL_REASON.NoteSlotTaken,
    );
    expect(refuses(model(), makeCommand(K.AddNote, { ...cardNote, noteId: TEST_ID.Note }))).toBe(
      REFUSAL_REASON.NoteExists,
    );
    const elsewhere = { ...cardNote, workoutId: OTHER_WORKOUT };
    expect(refuses(model(), makeCommand(K.AddNote, elsewhere))).toBe(
      REFUSAL_REASON.WorkoutExerciseMismatch,
    );
    expect(refuses(model([]), makeCommand(K.DeleteNote, { noteId: TEST_ID.Note }))).toBe(
      REFUSAL_REASON.NoteNotFound,
    );
    expect(refuses(model([]), makeCommand(K.EditNote, { noteId: TEST_ID.Note, text: 'x' }))).toBe(
      REFUSAL_REASON.NoteNotFound,
    );
  });
});

describe('EditWorkout', () => {
  it('toggles kg/lb for today; undo restores it', () => {
    const toLb = makeCommand(K.EditWorkout, { workoutId: TEST_ID.Workout, displayUnit: 'lb' });
    const m = model();
    const trip = roundTrip(m, toLb, clock);
    expect(trip.after).toEqual(trip.before);
    m.execute(toLb, clock);
    expect(m.getWorkout(TEST_ID.Workout)?.displayUnit).toBe('lb');
  });

  it('moves history times; undo restores them', () => {
    const times = {
      workoutId: TEST_ID.Workout,
      startedAt: testIsoAt(60),
      finishedAt: testIsoAt(4000),
    };
    const trip = roundTrip(model([], true), makeCommand(K.EditWorkout, times), clock);
    expect(trip.after).toEqual(trip.before);
  });

  it('refuses a finish on a running workout and a finish before the start', () => {
    const finish = { workoutId: TEST_ID.Workout, finishedAt };
    expect(refuses(model(), makeCommand(K.EditWorkout, finish))).toBe(
      REFUSAL_REASON.WorkoutNotFinished,
    );
    const early = { workoutId: TEST_ID.Workout, startedAt: testIsoAt(4000) };
    expect(refuses(model([], true), makeCommand(K.EditWorkout, early))).toBe(
      REFUSAL_REASON.FinishBeforeStart,
    );
    const unknown = { workoutId: testUuid(19), displayUnit: 'kg' } as const;
    expect(refuses(model(), makeCommand(K.EditWorkout, unknown))).toBe(
      REFUSAL_REASON.WorkoutNotFound,
    );
  });
});
