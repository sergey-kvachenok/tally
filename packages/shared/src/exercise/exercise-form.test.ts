import { describe, expect, it } from 'vitest';

import { EMPTY_EXERCISE_SETTINGS, type ExerciseSettings, type PlannedSet } from '../model/exercise';
import { testUuid } from '../testing';
import { switchType, switchWeightUnit } from './exercise-form';
import { resolveSettings } from './exercise-settings';
import { newSet, weightIn } from './set-editor';

const APP = { weightUnit: 'kg', defaultRestSec: 90 } as const;
const form = (settings: Partial<ExerciseSettings>, ...sets: Partial<PlannedSet>[]) => ({
  ...EMPTY_EXERCISE_SETTINGS,
  type: 'weight_reps' as const,
  ...settings,
  sets: sets.map((set, n) => ({ ...newSet(testUuid(n + 1)), ...set })),
});

describe('a change of the unit', () => {
  it('drops both steps and rounds the weights to the step of the equipment', () => {
    const before = form(
      { equipment: 'machine', ownWeightStep: 7.5, usesOwnWeightStep: true, weightStepUnit: 'kg' },
      weightIn(100, 'kg'),
      weightIn(null, 'kg'),
    );
    const after = switchWeightUnit(before, 'lb', APP);
    expect(after.sets.map(({ weight }) => weight)).toEqual([220, null]);
    expect(resolveSettings(after, APP)).toMatchObject({
      weightUnit: 'lb',
      weightStep: 10,
      ownWeightStep: null,
    });
    // Back again, the steps do not return.
    expect(resolveSettings(switchWeightUnit(after, 'kg', APP), APP).weightStep).toBe(5);
  });

  it('to the one the exercise follows only makes it its own', () => {
    const before = form({ weightStep: 0.5, weightStepUnit: 'kg' }, weightIn(101.3, 'kg'));
    expect(switchWeightUnit(before, 'kg', APP)).toEqual({ ...before, weightUnit: 'kg' });
  });
});

describe('a change of the type', () => {
  const before = form(
    { ownEquipment: 'Смит', usesOwnEquipment: true, note: 'Сиденье на 4' },
    { reps: 8 },
    { reps: 6, isCustomized: true },
  );

  it('empties the values and keeps how many sets there are once the user changed that', () => {
    const { sets } = switchType(before, 'time', true);
    expect(sets).toEqual([newSet(testUuid(1)), newSet(testUuid(2))]);
    expect(switchType(before, 'time', false).sets).toEqual([newSet(testUuid(1))]);
  });

  it('takes the equipment from a type that has none; its name and the note stay', () => {
    expect(switchType(before, 'bodyweight', true)).toMatchObject({
      type: 'bodyweight',
      equipment: null,
      usesOwnEquipment: false,
      ownEquipment: 'Смит',
      note: 'Сиденье на 4',
    });
    expect(switchType(before, 'weight_reps', true).usesOwnEquipment).toBe(true);
  });
});
