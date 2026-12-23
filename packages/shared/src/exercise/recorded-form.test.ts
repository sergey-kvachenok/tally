import { describe, expect, it } from 'vitest';

import type { CardioField } from '../model/exercise-constants';
import { parseCommand } from '../commands/command';
import { COMMAND_KIND } from '../commands/vocabulary';
import { makeCommand, makeExerciseForm, testUuid } from '../testing';
import { withToggledCardioField } from './exercise-type';
import { allowedSets, recordedForm } from './recorded-form';
import { newSet } from './set-editor';

const ID = testUuid(1);
/** The open form of a cardio exercise after everything was entered and chosen in it. */
const FULL = makeExerciseForm({
  type: 'cardio',
  muscleGroup: 'quads',
  ownEquipment: 'Смит',
  weightUnit: 'lb',
  ownWeightStep: 7.5,
  weightStepUnit: 'lb',
  distanceUnit: 'mi',
  timerMode: 'until_stopped',
  note: 'В парке',
  sets: [{ ...newSet(ID), distance: 3, distanceUnit: 'mi', timeSec: 600, reps: 40 }],
});
const recording = (...fields: readonly CardioField[]) =>
  recordedForm({
    ...FULL,
    recordsDistance: fields.includes('distance'),
    recordsTime: fields.includes('time'),
    recordsReps: fields.includes('reps'),
  });

describe('a saved cardio exercise', () => {
  const [distance, time, reps] = [
    { distance: 3, distanceUnit: 'mi' },
    { timeSec: 600 },
    { reps: 40 },
  ];
  // Requirements 2.1: each of the seven choices of its fields.
  it.each<[readonly CardioField[], object, string | null, string | null]>([
    [['distance'], { ...distance }, 'mi', null],
    [['time'], { ...time }, null, 'until_stopped'],
    [['reps'], { ...reps }, null, null],
    [['distance', 'time'], { ...distance, ...time }, 'mi', 'until_stopped'],
    [['distance', 'reps'], { ...distance, ...reps }, 'mi', null],
    [['time', 'reps'], { ...time, ...reps }, null, 'until_stopped'],
    [['distance', 'time', 'reps'], { ...distance, ...time, ...reps }, 'mi', 'until_stopped'],
  ])('of %s has just that', (fields, values, distanceUnit, timerMode) => {
    const saved = recording(...fields);
    expect(saved.sets).toEqual([{ ...newSet(ID), ...values }]);
    expect(saved).toMatchObject({
      muscleGroup: null,
      ownEquipment: null,
      weightUnit: null,
      ownWeightStep: null,
      weightStepUnit: null,
      distanceUnit,
      timerMode,
      note: 'В парке',
    });
  });
});

describe('a saved exercise of another type', () => {
  it('has nothing of cardio, and its own parts', () => {
    const form = { ...FULL, recordsTime: true, sets: [{ ...newSet(ID), reps: 5 }] };
    expect(recordedForm({ ...form, type: 'weight_reps' })).toEqual({
      ...form,
      type: 'weight_reps',
      recordsTime: false,
      distanceUnit: null,
      timerMode: null,
    });
    expect(recordedForm({ ...form, type: 'time' })).toMatchObject({
      muscleGroup: 'quads',
      timerMode: 'until_stopped',
      sets: [newSet(ID)],
    });
  });
});

describe('a number out of its bounds', () => {
  // Requirements 2.3: an added weight is at most 660 lb.
  const heavy = makeExerciseForm({
    type: 'bodyweight',
    sets: [{ ...newSet(ID), weight: 661, weightUnit: 'lb', reps: 5 }],
  });

  it('is not lost by a save: the command refuses it', () => {
    const saved = recordedForm(heavy);
    expect(saved.sets).toEqual(heavy.sets);
    expect(parseCommand(makeCommand(COMMAND_KIND.SaveExercise, saved))).toMatchObject({
      ok: false,
      issues: [{ path: 'payload.sets.0.weight' }],
    });
  });

  it('is left out of a stored set that opens', () => {
    expect(allowedSets(heavy, heavy.sets)).toEqual([{ ...newSet(ID), reps: 5 }]);
  });
});

describe('the fields of cardio', () => {
  it('are switched one by one, and the last one stays', () => {
    const both = { recordsDistance: true, recordsTime: true, recordsReps: false };
    const time = { recordsDistance: false, recordsTime: true, recordsReps: false };
    expect(withToggledCardioField(both, 'distance')).toEqual(time);
    expect(withToggledCardioField(time, 'time')).toBeNull();
    expect(withToggledCardioField(time, 'distance')).toEqual(both);
  });
});
