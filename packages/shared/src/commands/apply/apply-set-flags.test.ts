import { describe, expect, it } from 'vitest';

import {
  createWorkoutModel as modelWith,
  fixedClock,
  makeCommand,
  makeDoneSet,
  makeSet,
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

const K = COMMAND_KIND;
const clock = fixedClock();
const S2 = testUuid(41);
const refuses = (model: ReadModel, command: Command) =>
  refusalOf(applyCommand(model, command, clock));

describe('SetSetType', () => {
  const warmup = makeCommand(K.SetSetType, { ...ref, setType: 'warmup', typeSource: 'manual' });

  it('marks a warm-up by hand; undo restores the type and its source', () => {
    const model = modelWith([makeDoneSet()]);
    const trip = roundTrip(model, warmup, clock);
    expect(trip.result.ok && trip.result.inverse?.payload).toMatchObject({
      setType: 'work',
      typeSource: 'auto',
    });
    expect(trip.after).toEqual(trip.before);
  });

  it('refuses an unknown set', () => {
    expect(refuses(modelWith([]), warmup)).toBe(REFUSAL_REASON.SetNotFound);
  });
});

describe('SetRpe', () => {
  it('sets and clears RPE; undo restores the previous value', () => {
    const model = modelWith([makeDoneSet()]);
    expect(roundTrip(model, makeCommand(K.SetRpe, { ...ref, rpe: 8.5 }), clock).after).toEqual(
      model.domainState(),
    );
    model.execute(makeCommand(K.SetRpe, { ...ref, rpe: 9 }), clock);
    const trip = roundTrip(model, makeCommand(K.SetRpe, { ...ref, rpe: null }), clock);
    expect(trip.after).toEqual(trip.before);
    expect(model.getSet(TEST_ID.Set)?.rpe).toBe(9);
  });

  it('refuses a set on another card', () => {
    const wrong = makeCommand(K.SetRpe, { ...ref, workoutExerciseId: testUuid(21), rpe: 7 });
    expect(refuses(modelWith([makeDoneSet()]), wrong)).toBe(REFUSAL_REASON.SetExerciseMismatch);
  });
});

describe('MarkSetsNotDone and MarkSetsPending', () => {
  const sets = () => [makeSet(), makeSet({ id: S2, setNo: 2 })];
  const notDone = makeCommand(K.MarkSetsNotDone, {
    workoutExerciseId: TEST_ID.Card,
    setIds: [TEST_ID.Set, S2],
  });

  it('pending rows become not done; undo makes them pending again', () => {
    const model = modelWith(sets());
    const trip = roundTrip(model, notDone, clock);
    expect(trip.result.ok && trip.result.inverse?.kind).toBe(K.MarkSetsPending);
    expect(trip.after).toEqual(trip.before);
    model.execute(notDone, clock);
    expect(model.getSetsOfExercise(TEST_ID.Card).map((s) => s.status)).toEqual([
      'not_done',
      'not_done',
    ]);
    const back = roundTrip(model, makeCommand(K.MarkSetsPending, notDone.payload), clock);
    expect(back.after).toEqual(back.before);
  });

  it('refuses all of it when one set is in another status or unknown', () => {
    const withDone = [makeDoneSet(), makeSet({ id: S2, setNo: 2 })];
    expect(refuses(modelWith(withDone), notDone)).toBe(REFUSAL_REASON.SetStatusMismatch);
    expect(refuses(modelWith(sets()), makeCommand(K.MarkSetsPending, notDone.payload))).toBe(
      REFUSAL_REASON.SetStatusMismatch,
    );
    expect(refuses(modelWith([makeSet()]), notDone)).toBe(REFUSAL_REASON.SetNotFound);
  });
});
