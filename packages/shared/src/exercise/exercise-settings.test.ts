import { describe, expect, it } from 'vitest';

import { EMPTY_EXERCISE_SETTINGS as EMPTY, type ExerciseSettings } from '../model/exercise';
import {
  resolveSettings,
  withEquipment,
  withOwnEquipment,
  withoutOwnEquipment,
  withTimerMode,
  withStepChange,
} from './exercise-settings';
import { chosenOwnStep, chosenStep, NO_OWN_STEP } from './step-change';

const KG = { weightUnit: 'kg', distanceUnit: 'km', defaultRestSec: 90 } as const;
const LB = { weightUnit: 'lb', distanceUnit: 'mi', defaultRestSec: 120 } as const;
const stepOf = (settings: ExerciseSettings, defaults: typeof KG | typeof LB): number =>
  resolveSettings(settings, defaults).weightStep;

describe('the settings of an exercise', () => {
  it('without its own values are the app’s, and follow them', () => {
    expect(resolveSettings(EMPTY, KG)).toMatchObject({
      weightUnit: 'kg',
      distanceUnit: 'km',
      restSec: 90,
    });
    expect(resolveSettings(EMPTY, LB)).toMatchObject({
      weightUnit: 'lb',
      distanceUnit: 'mi',
      restSec: 120,
    });
  });

  it('time a set as planned until «До остановки» is chosen; the chosen mode again changes nothing', () => {
    expect(resolveSettings(EMPTY, KG).timerMode).toBe('planned');
    expect(withTimerMode(EMPTY, 'planned', KG)).toBe(EMPTY);
    const counting = withTimerMode(EMPTY, 'until_stopped', KG);
    expect(counting.timerMode).toBe('until_stopped');
    expect(resolveSettings(withTimerMode(counting, 'planned', KG), KG).timerMode).toBe('planned');
  });

  it('are its own once it has them; no rest is a value', () => {
    const own: ExerciseSettings = { ...EMPTY, weightUnit: 'lb', restSec: 0 };
    expect(resolveSettings(own, KG)).toMatchObject({ weightUnit: 'lb', restSec: 0 });
  });

  // Requirements 2.3 «Шаг веса».
  it.each([
    ['barbell', 2.5, 5],
    ['dumbbell', 2, 5],
    ['machine', 5, 10],
    ['cable', 2.5, 5],
    ['kettlebell', 2.5, 5],
    [null, 2.5, 5],
  ] as const)('the step of %s is %s kg or %s lb', (equipment, kg, lb) => {
    expect(stepOf({ ...EMPTY, equipment }, KG)).toBe(kg);
    expect(stepOf({ ...EMPTY, equipment }, LB)).toBe(lb);
  });

  it('a step of kilograms says nothing in pounds, though the exercise follows the app’s unit', () => {
    const chosen = withStepChange(EMPTY, chosenStep(0.5), 'kg');
    const own = withStepChange(EMPTY, chosenOwnStep(7.5), 'kg');
    expect([stepOf(chosen, KG), stepOf(chosen, LB)]).toEqual([0.5, 5]);
    expect([stepOf(own, KG), stepOf(own, LB)]).toEqual([7.5, 5]);
    expect(resolveSettings(own, LB).ownWeightStep).toBeNull();
    // Nor is it kept beside a step chosen in pounds.
    expect(withStepChange(own, chosenStep(10), 'lb').ownWeightStep).toBeNull();
  });

  it('another step does not wipe the own one', () => {
    const settings = withStepChange(
      withStepChange(EMPTY, chosenOwnStep(7.5), 'kg'),
      chosenStep(1),
      'kg',
    );
    expect(resolveSettings(settings, KG)).toMatchObject({ weightStep: 1, ownWeightStep: 7.5 });
  });

  it('a change of the equipment returns the step to the equipment’s and keeps the own values', () => {
    const smith = withOwnEquipment(withStepChange(EMPTY, chosenOwnStep(7.5), 'kg'), 'Смит');
    expect(smith).toMatchObject({ equipment: null, ownEquipment: 'Смит', usesOwnEquipment: true });
    expect(resolveSettings(smith, KG)).toMatchObject({ weightStep: 2.5, ownWeightStep: 7.5 });
    const machine = withEquipment(withStepChange(smith, chosenStep(1), 'kg'), 'machine');
    expect(machine).toMatchObject({ ownEquipment: 'Смит', usesOwnEquipment: false });
    expect(stepOf(machine, KG)).toBe(5);
    expect(withEquipment(machine, null).equipment).toBeNull();
  });

  // Requirements 4.6 «Ввод с клавиатуры»: an emptied field is an empty value.
  it('an emptied own step or equipment is no more; another one that is chosen stays', () => {
    const own = withStepChange(EMPTY, chosenOwnStep(7.5), 'kg');
    expect(resolveSettings(withStepChange(own, NO_OWN_STEP, 'kg'), KG)).toMatchObject({
      weightStep: 2.5,
      ownWeightStep: null,
    });
    expect(
      stepOf(withStepChange(withStepChange(own, chosenStep(1), 'kg'), NO_OWN_STEP, 'kg'), KG),
    ).toBe(1);
    const smith = withOwnEquipment(EMPTY, 'Смит');
    expect(withoutOwnEquipment(smith)).toMatchObject(EMPTY);
    const machine = withStepChange(withEquipment(smith, 'machine'), chosenStep(1), 'kg');
    expect(withoutOwnEquipment(machine)).toMatchObject({
      equipment: 'machine',
      ownEquipment: null,
      weightStep: 1,
    });
  });
});
