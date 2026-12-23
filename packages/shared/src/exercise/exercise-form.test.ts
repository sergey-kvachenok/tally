import { describe, expect, it } from 'vitest';

import { EMPTY_EXERCISE_SETTINGS, type ExerciseSettings, type PlannedSet } from '../model/exercise';
import type { Equipment, ExerciseType } from '../model/exercise-constants';
import { makeExerciseSet, testUuid } from '../testing';
import {
  newExerciseSets,
  openedSets,
  savedSets,
  switchDistanceUnit,
  switchType,
  switchWeightUnit,
} from './exercise-form';
import { resolveSettings } from './exercise-settings';
import { addSet, distanceIn, editSet, newSet, weightIn } from './set-editor';

const APP = { weightUnit: 'kg', distanceUnit: 'km', defaultRestSec: 90 } as const;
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

  it('to the one it already reads in changes nothing, whether it is its own or the followed one', () => {
    const before = form({ weightStep: 0.5, weightStepUnit: 'kg' }, weightIn(101.3, 'kg'));
    expect(switchWeightUnit(before, 'kg', APP)).toEqual(before);
    const own = { ...before, weightUnit: 'kg' } as const;
    expect(switchWeightUnit(own, 'kg', APP)).toEqual(own);
  });
});

describe('a weight at its bound', () => {
  // Requirements 2.3: 1000 kg is 2205 lb, an added 300 kg is 660 lb, whatever the default step is.
  it.each<[ExerciseType, Equipment | null, number, number, number]>([
    ['weight_reps', null, 1000, 2205, 1000],
    ['weight_reps', 'barbell', 1000, 2205, 1000],
    ['weight_reps', 'dumbbell', 1000, 2205, 1000],
    ['weight_reps', 'machine', 1000, 2200, 1000],
    ['weight_reps', 'cable', 1000, 2205, 1000],
    ['weight_reps', 'kettlebell', 1000, 2205, 1000],
    ['bodyweight', null, 300, 660, 300],
    ['bodyweight', null, -300, -660, -300],
  ])('of %s with %s: %s kg is %s lb and %s kg', (type, equipment, kg, lb, back) => {
    const before = { ...form({ equipment }, weightIn(kg, 'kg')), type };
    const inLb = switchWeightUnit(before, 'lb', APP);
    expect(inLb.sets[0]).toMatchObject(weightIn(lb, 'lb'));
    expect(switchWeightUnit(inLb, 'kg', APP).sets[0]).toMatchObject(weightIn(back, 'kg'));
  });
});

describe('a change of the unit of the distance', () => {
  const run = (distance: number) => ({
    ...form({ recordsDistance: true }, distanceIn(distance, 'km')),
    type: 'cardio' as const,
  });

  it('reads every distance in it, to 0.1, and leaves the unit of the weight', () => {
    const inMi = switchDistanceUnit(run(5), 'mi', APP);
    expect(inMi).toMatchObject({ distanceUnit: 'mi', weightUnit: null });
    expect(inMi.sets[0]).toMatchObject({ distance: 3.1, distanceUnit: 'mi' });
  });

  it('at the bound there and back is what it was', () => {
    const inMi = switchDistanceUnit(run(1000), 'mi', APP);
    expect(inMi.sets[0]?.distance).toBe(621.4);
    expect(switchDistanceUnit(inMi, 'km', APP).sets[0]?.distance).toBe(1000);
  });

  it('to the one it already reads in changes nothing', () => {
    const before = run(5.25);
    expect(switchDistanceUnit(before, 'km', APP)).toBe(before);
  });
});

describe('a new exercise', () => {
  it('begins with one empty set, and has as many after a change of the type', () => {
    let last = 0;
    const sets = newExerciseSets(() => testUuid((last += 1)));
    expect(sets).toEqual([newSet(testUuid(1))]);
    expect(switchType(form({}, ...sets), 'time', false).sets).toEqual(sets);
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

describe('a change of the type to cardio', () => {
  it('records the distance and the time, or what was chosen for it before', () => {
    const cardio = switchType(form({}), 'cardio', false);
    expect(cardio).toMatchObject({ recordsDistance: true, recordsTime: true, recordsReps: false });
    const chosen = { ...cardio, recordsDistance: false, recordsReps: true };
    expect(switchType(switchType(chosen, 'time', false), 'cardio', false)).toMatchObject({
      recordsDistance: false,
      recordsTime: true,
      recordsReps: true,
    });
  });
});

describe('the stored sets in the form', () => {
  const opened = (type: ExerciseType, values: Partial<PlannedSet>) =>
    openedSets({ ...form({ weightUnit: 'lb' }), type }, [makeExerciseSet(values)], APP);
  const id = makeExerciseSet().id;

  it('have their weights in the unit of the exercise and nothing of the row', () => {
    expect(opened('weight_reps', { ...weightIn(100, 'kg'), reps: 5, isCustomized: true })).toEqual([
      { ...newSet(id), ...weightIn(220, 'lb'), reps: 5, isCustomized: true },
    ]);
  });

  it('have only what the type records', () => {
    const lifted = { ...weightIn(-10, 'lb'), reps: 5 };
    expect(opened('bodyweight', lifted)).toEqual([{ ...newSet(id), ...lifted }]);
    expect(opened('weight_reps', lifted)).toEqual([{ ...newSet(id), reps: 5 }]);
    expect(opened('time', lifted)).toEqual([newSet(id)]);
    expect(opened('cardio', { ...lifted, ...distanceIn(5, 'km') })).toEqual([newSet(id)]);
  });
});

describe('a save of the form after the app’s unit became the other one', () => {
  const LB = { ...APP, weightUnit: 'lb' } as const;
  const exercise = form(
    { ownWeightStep: 7.5, usesOwnWeightStep: true, weightStepUnit: 'kg' },
    { ...weightIn(1, 'kg'), reps: 5 },
    { ...weightIn(101, 'kg'), reps: 3 },
  );
  const stored = exercise.sets;
  const opened = openedSets(exercise, stored, LB);
  const saved = (sets: readonly PlannedSet[]) =>
    savedSets(exercise, stored, LB, { ...exercise, sets });

  it('keeps the numbers and units of the weights nobody touched', () => {
    expect(opened).toMatchObject([weightIn(0, 'lb'), weightIn(225, 'lb')]);
    expect(saved(opened)).toEqual(stored);
    // Read in kilograms again, they are what they were.
    expect(openedSets(exercise, saved(opened), APP)).toEqual(stored);
  });

  it('writes the weight that changed, by itself or from an earlier set, and no other', () => {
    expect(saved(editSet(opened, 1, weightIn(230, 'lb')))).toMatchObject([
      weightIn(1, 'kg'),
      weightIn(230, 'lb'),
    ]);
    expect(saved(editSet(opened, 0, weightIn(45, 'lb')))).toMatchObject([
      weightIn(45, 'lb'),
      weightIn(45, 'lb'),
    ]);
    expect(saved(editSet(opened, 1, { reps: 4 }))).toMatchObject([
      weightIn(1, 'kg'),
      { ...weightIn(101, 'kg'), reps: 4 },
    ]);
    expect(saved(addSet(opened, testUuid(9)))[2]).toMatchObject(weightIn(225, 'lb'));
  });

  it('writes what the switch of the unit in the form shows', () => {
    const inKg = { ...exercise, weightUnit: 'kg' } as const;
    const { sets } = switchWeightUnit({ ...inKg, sets: openedSets(inKg, stored, APP) }, 'lb', APP);
    expect(savedSets(inKg, stored, APP, { ...inKg, sets })).toMatchObject([
      weightIn(0, 'lb'),
      weightIn(225, 'lb'),
    ]);
  });

  it('keeps a distance nobody touched, and writes the one that changed', () => {
    const run = { ...form({ recordsDistance: true, recordsReps: true }), type: 'cardio' as const };
    const ran = [
      { ...newSet(testUuid(1)), ...distanceIn(5.25, 'km') },
      { ...newSet(testUuid(2)), ...distanceIn(10, 'km') },
    ];
    const MI = { ...APP, distanceUnit: 'mi' } as const;
    const shown = openedSets(run, ran, MI);
    expect(shown).toMatchObject([distanceIn(3.3, 'mi'), distanceIn(6.2, 'mi')]);
    expect(savedSets(run, ran, MI, { ...run, sets: shown })).toEqual(ran);
    const changed = editSet(editSet(shown, 1, distanceIn(6.5, 'mi')), 0, { reps: 50 });
    expect(savedSets(run, ran, MI, { ...run, sets: changed })).toMatchObject([
      { ...distanceIn(5.25, 'km'), reps: 50 },
      distanceIn(6.5, 'mi'),
    ]);
  });

  it('leaves the step of the other unit to return with it', () => {
    expect(resolveSettings(exercise, LB)).toMatchObject({ weightStep: 5, ownWeightStep: null });
    expect(resolveSettings(exercise, APP).weightStep).toBe(7.5);
  });
});
