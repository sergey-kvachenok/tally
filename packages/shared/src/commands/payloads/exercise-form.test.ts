import { describe, expect, it } from 'vitest';

import { newSet } from '../../exercise/set-editor';
import {
  EQUIPMENT_NAME_MAX_LENGTH,
  EXERCISE_NAME_MAX_LENGTH,
  EXERCISE_SETS_MAX,
  REPS_MIN,
} from '../../model/exercise-constants';
import { makeCommand, makeExerciseForm, testUuid } from '../../testing';
import { parseCommand } from '../command';
import { COMMAND_KIND } from '../vocabulary';

type Overrides = Parameters<typeof makeExerciseForm>[0];
/** The fields the phone refuses the form for, each once; none when it takes it. */
const refusedFor = (overrides: Overrides): readonly string[] => {
  const parsed = parseCommand(
    makeCommand(COMMAND_KIND.CreateExercise, makeExerciseForm(overrides)),
  );
  return parsed.ok
    ? []
    : [...new Set(parsed.issues.map(({ path }) => path.replace('payload.', '')))];
};
const oneSet = (values: object): Overrides => ({ sets: [{ ...newSet(testUuid(70)), ...values }] });
type Choice = { distance?: boolean; time?: boolean; reps?: boolean } & Overrides;
/** Cardio that records what is chosen, with one set of `values`. */
const cardio = (
  { distance = false, time = false, reps = false, ...rest }: Choice,
  values: object = {},
): Overrides => ({
  type: 'cardio',
  recordsDistance: distance,
  recordsTime: time,
  recordsReps: reps,
  ...rest,
  ...oneSet(values),
});

describe('the form of an own exercise', () => {
  it.each<[string, Overrides]>([
    ['nothing set', {}],
    ['the longest name', { name: 'я'.repeat(EXERCISE_NAME_MAX_LENGTH) }],
    ['a weight, repetitions', oneSet({ weight: 0, weightUnit: 'kg', reps: 5 })],
    ['a taken off weight', { type: 'bodyweight', ...oneSet({ weight: -10, weightUnit: 'kg' }) }],
    ['a time', { type: 'time', ...oneSet({ timeSec: 60 }) }],
    ['the most weight in kilograms', oneSet({ weight: 1000, weightUnit: 'kg' })],
    ['the most weight in pounds', oneSet({ weight: 2205, weightUnit: 'lb' })],
    ...([300, -300] as const).map((weight): [string, Overrides] => [
      `an added weight of ${weight} kg`,
      { type: 'bodyweight', ...oneSet({ weight, weightUnit: 'kg' }) },
    ]),
    ['the largest own step', { ownWeightStep: 50, weightStepUnit: 'kg' }],
    ['the largest own step in pounds', { ownWeightStep: 110, weightStepUnit: 'lb' }],
    ['no rest', { restSec: 0 }],
    ['an offered step of its unit', { weightStep: 10, weightStepUnit: 'lb' }],
    ['any own step', { ownWeightStep: 0.25, usesOwnWeightStep: true, weightStepUnit: 'kg' }],
    // Kept while another one is chosen.
    ['an own equipment not chosen', { equipment: 'barbell', ownEquipment: 'Смит' }],
    ['a set timer', { type: 'time', timerMode: 'until_stopped' }],
    ['a cardio exercise of a distance', cardio({ distance: true, distanceUnit: 'mi' })],
    ['a timer of a cardio exercise with time', cardio({ time: true, timerMode: 'planned' })],
    ['a distance of 0', cardio({ distance: true }, { distance: 0, distanceUnit: 'km' })],
    [
      'the longest distance in kilometers',
      cardio({ distance: true }, { distance: 1000, distanceUnit: 'km' }),
    ],
    [
      'the longest distance in miles',
      cardio({ distance: true }, { distance: 621.4, distanceUnit: 'mi' }),
    ],
  ])('is taken with %s', (_name, overrides) => {
    expect(refusedFor(overrides)).toEqual([]);
  });

  it.each<[string, Overrides, string | readonly string[]]>([
    ['a longer name', { name: 'я'.repeat(EXERCISE_NAME_MAX_LENGTH + 1) }, 'name'],
    ['no name', { name: '' }, 'name'],
    ['a name of spaces', { name: ' \n ' }, 'name'],
    [
      'a longer name of an equipment',
      { ownEquipment: 'С'.repeat(EQUIPMENT_NAME_MAX_LENGTH + 1) },
      'ownEquipment',
    ],
    ['an own equipment chosen without a name', { usesOwnEquipment: true }, 'ownEquipment'],
    ['equipment of another type', { type: 'bodyweight', equipment: 'barbell' }, 'equipment'],
    ['the own equipment of another type', { type: 'time', ownEquipment: 'Смит' }, 'ownEquipment'],
    ['a unit of the weight without a weight', { type: 'time', weightUnit: 'lb' }, 'weightUnit'],
    ['a cardio exercise that records nothing', cardio({}), 'type'],
    ['a field of cardio on another type', { recordsReps: true }, 'recordsReps'],
    ['a group of cardio', cardio({ time: true, muscleGroup: 'quads' }), 'muscleGroup'],
    ['equipment of cardio', cardio({ time: true, equipment: 'machine' }), 'equipment'],
    [
      'a weight step of cardio',
      cardio({ time: true, ownWeightStep: 5, weightStepUnit: 'kg' }),
      ['ownWeightStep', 'weightStepUnit'],
    ],
    [
      'a unit of a distance that is not recorded',
      cardio({ time: true, distanceUnit: 'mi' }),
      'distanceUnit',
    ],
    ['a timer without a time', cardio({ distance: true, timerMode: 'planned' }), 'timerMode'],
    ['a timer of repetitions', { timerMode: 'planned' }, 'timerMode'],
    [
      'a distance that is not recorded',
      cardio({ time: true }, { distance: 5, distanceUnit: 'km' }),
      'sets.0.distance',
    ],
    ['a time that is not recorded', cardio({ distance: true }, { timeSec: 60 }), 'sets.0.timeSec'],
    [
      'a longer distance in kilometers',
      cardio({ distance: true }, { distance: 1000.01, distanceUnit: 'km' }),
      'sets.0.distance',
    ],
    [
      'a longer distance in miles',
      cardio({ distance: true }, { distance: 621.5, distanceUnit: 'mi' }),
      'sets.0.distance',
    ],
    ['a distance of no unit', cardio({ distance: true }, { distance: 5 }), 'sets.0.distanceUnit'],
    ['a step of the other unit', { weightStep: 10, weightStepUnit: 'kg' }, 'weightStep'],
    ['a step of no unit', { ownWeightStep: 7.5 }, 'weightStepUnit'],
    ['no sets', { sets: [] }, 'sets'],
    [
      'more sets than there may be',
      { sets: Array.from({ length: EXERCISE_SETS_MAX + 1 }, (_, n) => newSet(testUuid(n))) },
      'sets',
    ],
    ['one set twice', { sets: [newSet(testUuid(1)), newSet(testUuid(1))] }, 'sets.1.id'],
    ['a weight below 0', oneSet({ weight: -1, weightUnit: 'kg' }), 'sets.0.weight'],
    // The bound is the one of its own unit and type (requirements 2.3).
    [
      'a larger weight in kilograms',
      oneSet({ weight: 1000.01, weightUnit: 'kg' }),
      'sets.0.weight',
    ],
    ['a larger weight in pounds', oneSet({ weight: 2205.01, weightUnit: 'lb' }), 'sets.0.weight'],
    [
      'a larger added weight',
      { type: 'bodyweight', ...oneSet({ weight: 300.01, weightUnit: 'kg' }) },
      'sets.0.weight',
    ],
    [
      'a larger weight taken off',
      { type: 'bodyweight', ...oneSet({ weight: -660.01, weightUnit: 'lb' }) },
      'sets.0.weight',
    ],
    ['a larger own step', { ownWeightStep: 50.01, weightStepUnit: 'kg' }, 'ownWeightStep'],
    [
      'a larger own step in pounds',
      { ownWeightStep: 110.01, weightStepUnit: 'lb' },
      'ownWeightStep',
    ],
    ['a weight of no unit', oneSet({ weight: 100 }), 'sets.0.weightUnit'],
    ['no repetitions', oneSet({ reps: REPS_MIN - 1 }), 'sets.0.reps'],
    ['a time of another type', oneSet({ timeSec: 60 }), 'sets.0.timeSec'],
    ['repetitions of another type', { type: 'time', ...oneSet({ reps: 5 }) }, 'sets.0.reps'],
  ])('is refused with %s', (_name, overrides, field) => {
    expect(refusedFor(overrides)).toEqual([field].flat());
  });

  it('does not say whose the exercise is or how many workouts had it', () => {
    const form = { ...makeExerciseForm(), workoutCount: 3 };
    const command = {
      ...makeCommand(COMMAND_KIND.SaveExercise, makeExerciseForm()),
      payload: form,
    };
    expect(parseCommand(command).ok).toBe(false);
  });
});
