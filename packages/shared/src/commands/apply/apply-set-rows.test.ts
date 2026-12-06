import { describe, expect, it } from 'vitest';

import {
  createWorkoutModel as modelWith,
  fixedClock,
  makeCommand,
  makeDoneSet,
  makePlannedSet,
  refusalOf,
  roundTrip,
  TEST_ID,
  TEST_SET_REF as ref,
  testUuid,
} from '../../testing';
import type { Command } from '../command';
import { REFUSAL_REASON } from '../refusal';
import { COMMAND_KIND } from '../vocabulary';
import { applyCommand } from './apply-command';
import type { ReadModel } from './read-model';

const clock = fixedClock();
const planned = makePlannedSet();
const doneSet = makeDoneSet();
const refuses = (model: ReadModel, command: Command) =>
  refusalOf(applyCommand(model, command, clock));

const deleteSet = makeCommand(COMMAND_KIND.DeleteSet, ref);
const addSet = makeCommand(COMMAND_KIND.AddSet, {
  setId: testUuid(101),
  workoutExerciseId: TEST_ID.Card,
  setNo: 2,
  roundNo: null,
  setType: 'work',
  typeSource: 'auto',
  inputUnit: 'kg',
  plannedWeightKg: 100,
  plannedReps: 10,
  plannedSeconds: null,
  plannedRestSec: 120,
});

describe('AddSet', () => {
  it('adds a pending row with its plan; undo deletes it', () => {
    const model = modelWith([planned]);
    const trip = roundTrip(model, addSet, clock);
    expect(trip.result.ok && trip.result.inverse?.kind).toBe(COMMAND_KIND.DeleteSet);
    expect(trip.after).toEqual(trip.before);
    model.execute(addSet, clock);
    expect(model.getSet(testUuid(101))).toMatchObject({ status: 'pending', setNo: 2, reps: null });
  });

  it('refuses a taken number, a reused id and a missing card', () => {
    const taken = makeCommand(COMMAND_KIND.AddSet, { ...addSet.payload, setNo: 1 });
    expect(refuses(modelWith([planned]), taken)).toBe(REFUSAL_REASON.SetNoTaken);
    const reused = makeCommand(COMMAND_KIND.AddSet, { ...addSet.payload, setId: TEST_ID.Set });
    expect(refuses(modelWith([planned]), reused)).toBe(REFUSAL_REASON.SetExists);
    const orphan = makeCommand(COMMAND_KIND.AddSet, {
      ...addSet.payload,
      workoutExerciseId: testUuid(21),
    });
    expect(refuses(modelWith([]), orphan)).toBe(REFUSAL_REASON.WorkoutExerciseNotFound);
  });
});

describe('DeleteSet and RestoreSet', () => {
  it('delete; undo restores the full snapshot', () => {
    const trip = roundTrip(modelWith([doneSet]), deleteSet, clock);
    expect(trip.result.ok && trip.result.inverse).toEqual({
      kind: COMMAND_KIND.RestoreSet,
      payload: { set: doneSet },
    });
    expect(trip.undoResult?.ok).toBe(true);
    expect(trip.after).toEqual(trip.before);
  });

  it('restore; undo deletes again', () => {
    const restore = makeCommand(COMMAND_KIND.RestoreSet, { set: doneSet });
    const trip = roundTrip(modelWith([]), restore, clock);
    expect(trip.result.ok).toBe(true);
    expect(trip.after).toEqual(trip.before);
  });

  it('refuses restoring over an existing set', () => {
    const restore = makeCommand(COMMAND_KIND.RestoreSet, { set: doneSet });
    expect(refuses(modelWith([doneSet]), restore)).toBe(REFUSAL_REASON.SetExists);
  });
});
