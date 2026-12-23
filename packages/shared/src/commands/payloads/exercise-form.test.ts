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
/** The fields the phone refuses the form for, none when it takes it. */
const refusedFor = (overrides: Overrides): readonly string[] => {
  const parsed = parseCommand(
    makeCommand(COMMAND_KIND.CreateExercise, makeExerciseForm(overrides)),
  );
  return parsed.ok ? [] : parsed.issues.map(({ path }) => path.replace('payload.', ''));
};
const oneSet = (values: object): Overrides => ({ sets: [{ ...newSet(testUuid(70)), ...values }] });

describe('the form of an own exercise', () => {
  it.each<[string, Overrides]>([
    ['nothing set', {}],
    ['the longest name', { name: 'я'.repeat(EXERCISE_NAME_MAX_LENGTH) }],
    ['a weight, repetitions', oneSet({ weight: 0, weightUnit: 'kg', reps: 5 })],
    ['a taken off weight', { type: 'bodyweight', ...oneSet({ weight: -10, weightUnit: 'kg' }) }],
    ['a time', { type: 'time', ...oneSet({ timeSec: 60 }) }],
    ['no rest', { restSec: 0 }],
    ['an offered step of its unit', { weightStep: 10, weightStepUnit: 'lb' }],
    ['any own step', { ownWeightStep: 0.25, usesOwnWeightStep: true, weightStepUnit: 'kg' }],
    // Kept while another one is chosen, and while the type has no equipment.
    ['an own equipment not chosen', { type: 'time', ownEquipment: 'Смит' }],
  ])('is taken with %s', (_name, overrides) => {
    expect(refusedFor(overrides)).toEqual([]);
  });

  it.each<[string, Overrides, string]>([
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
    ['a weight of no unit', oneSet({ weight: 100 }), 'sets.0.weightUnit'],
    ['no repetitions', oneSet({ reps: REPS_MIN - 1 }), 'sets.0.reps'],
    ['a time of another type', oneSet({ timeSec: 60 }), 'sets.0.timeSec'],
    ['repetitions of another type', { type: 'time', ...oneSet({ reps: 5 }) }, 'sets.0.reps'],
  ])('is refused with %s', (_name, overrides, field) => {
    expect(refusedFor(overrides)).toEqual([field]);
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
