import { describe, expect, it } from 'vitest';

import {
  createWorkoutModel as modelWith,
  fixedClock,
  makeCommand,
  makeDoneSet,
  makePlannedSet,
  makeSet,
  refusalOf,
  roundTrip,
  TEST_ID,
  TEST_SET_REF as ref,
  testIsoAt,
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

const logSet = makeCommand(COMMAND_KIND.LogSet, {
  ...ref,
  weightKg: 100,
  reps: 10,
  seconds: null,
  distanceM: null,
  rpe: 8,
  inputUnit: 'kg',
  inputValue: 100,
  plannedRestSec: 120,
  actualRestSec: 150,
  doneAt: testIsoAt(60),
});
const startSet = makeCommand(COMMAND_KIND.StartSet, { ...ref, startedAt: testIsoAt(30) });
const editSet = makeCommand(COMMAND_KIND.EditSet, { ...ref, reps: 8, actualRestSec: 100 });
describe('LogSet', () => {
  it('marks the set done with its values and rest overrun', () => {
    const model = modelWith([planned]);
    expect(model.execute(logSet, clock).ok).toBe(true);
    expect(model.getSet(TEST_ID.Set)).toMatchObject({
      status: 'done',
      weightKg: 100,
      reps: 10,
      rpe: 8,
      doneAt: testIsoAt(60),
      actualRestSec: 150,
      restOverrunSec: 30,
      startedAt: null,
    });
  });

  it('keeps an earlier startedAt', () => {
    const model = modelWith([makeSet({ ...planned, startedAt: testIsoAt(30) })]);
    model.execute(logSet, clock);
    expect(model.getSet(TEST_ID.Set)?.startedAt).toBe(testIsoAt(30));
  });

  it('undo (UnlogSet) restores the pending row field for field', () => {
    const trip = roundTrip(modelWith([planned]), logSet, clock);
    expect(trip.result.ok && trip.result.inverse?.kind).toBe(COMMAND_KIND.UnlogSet);
    expect(trip.undoResult?.ok).toBe(true);
    expect(trip.after).toEqual(trip.before);
  });

  it('a set done in a finished workout is kept; finishedAt moves to a later doneAt', () => {
    for (const [finishedAt, after] of [
      [testIsoAt(30), testIsoAt(60)],
      [testIsoAt(3600), testIsoAt(3600)],
    ] as const) {
      const model = modelWith([planned], finishedAt);
      expect(model.execute(logSet, clock).ok).toBe(true);
      expect(model.getWorkout(TEST_ID.Workout)?.finishedAt).toBe(after);
    }
  });

  it('refuses a done set, a start after done, a wrong card', () => {
    expect(refuses(modelWith([doneSet]), logSet)).toBe(REFUSAL_REASON.SetAlreadyDone);
    const late = makeSet({ ...planned, startedAt: testIsoAt(90) });
    expect(refuses(modelWith([late]), logSet)).toBe(REFUSAL_REASON.SetStartAfterDone);
    const elsewhere = makeSet({ ...planned, workoutExerciseId: testUuid(21) });
    expect(refuses(modelWith([elsewhere]), logSet)).toBe(REFUSAL_REASON.SetExerciseMismatch);
    expect(refuses(modelWith([]), logSet)).toBe(REFUSAL_REASON.SetNotFound);
  });

  it('gives the same change set when applied twice to the same state', () => {
    const model = modelWith([planned]);
    expect(applyCommand(model, logSet, clock)).toEqual(applyCommand(model, logSet, clock));
  });
});

describe('UnlogSet', () => {
  it('undo (LogSet) logs the set again with its original values', () => {
    const unlog = makeCommand(COMMAND_KIND.UnlogSet, {
      ...ref,
      restore: {
        status: 'pending',
        doneAt: null,
        weightKg: null,
        reps: null,
        seconds: null,
        distanceM: null,
        rpe: null,
        inputUnit: 'kg',
        inputValue: null,
        plannedRestSec: 120,
        actualRestSec: null,
      },
    });
    const trip = roundTrip(modelWith([doneSet]), unlog, clock);
    expect(trip.result.ok && trip.result.inverse?.kind).toBe(COMMAND_KIND.LogSet);
    expect(trip.after).toEqual(trip.before);
    expect(refuses(modelWith([planned]), unlog)).toBe(REFUSAL_REASON.SetNotDone);
  });
});

describe('EditSet', () => {
  it('changes only the given fields and recomputes the overrun', () => {
    const model = modelWith([doneSet]);
    model.execute(editSet, clock);
    expect(model.getSet(TEST_ID.Set)).toMatchObject({
      reps: 8,
      weightKg: 100,
      actualRestSec: 100,
      restOverrunSec: 0,
    });
  });

  it('undo restores the previous values of exactly those fields', () => {
    const trip = roundTrip(modelWith([doneSet]), editSet, clock);
    expect(trip.result.ok && trip.result.inverse).toEqual({
      kind: COMMAND_KIND.EditSet,
      payload: { ...ref, reps: 10, actualRestSec: 150 },
    });
    expect(trip.after).toEqual(trip.before);
  });
});

describe('StartSet', () => {
  it('records startedAt; undo clears it again', () => {
    const trip = roundTrip(modelWith([planned]), startSet, clock);
    expect(trip.result.ok && trip.result.inverse).toEqual({
      kind: COMMAND_KIND.StartSet,
      payload: { ...ref, startedAt: null },
    });
    expect(trip.after).toEqual(trip.before);
  });

  it('then LogSet keeps the start', () => {
    const model = modelWith([planned]);
    model.execute(startSet, clock);
    model.execute(logSet, clock);
    expect(model.getSet(TEST_ID.Set)).toMatchObject({ startedAt: testIsoAt(30), status: 'done' });
  });

  it('refuses a start after done and a start in a finished workout', () => {
    const late = makeCommand(COMMAND_KIND.StartSet, { ...ref, startedAt: testIsoAt(90) });
    expect(refuses(modelWith([doneSet]), late)).toBe(REFUSAL_REASON.SetStartAfterDone);
    expect(refuses(modelWith([planned], testIsoAt(3600)), startSet)).toBe(
      REFUSAL_REASON.WorkoutFinished,
    );
  });
});
