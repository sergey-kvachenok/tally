import type { DistanceUnit, WeightUnit } from '../model/constants';
import type { ExerciseSettings } from '../model/exercise';
import { type Equipment, SET_TIMER_MODE, type SetTimerMode } from '../model/exercise-constants';
import type { UserSettings } from '../model/user';
import { defaultWeightStep } from './weight-step';

// What the settings of an exercise come to, its own values or what applies without them, and how a
// choice changes them (requirements 2.3, 4.6; the stored shape: model/exercise.ts).

/** The app's settings that apply to an exercise without its own (requirements 8). */
export type SettingDefaults = Pick<UserSettings, 'weightUnit' | 'distanceUnit' | 'defaultRestSec'>;

/** What a set timer does while the user chose nothing (requirements 2.3 «Таймер подхода»). */
export const DEFAULT_SET_TIMER_MODE = SET_TIMER_MODE.Planned;

export type ResolvedSettings = {
  readonly weightUnit: WeightUnit;
  /** In `weightUnit`. */
  readonly weightStep: number;
  /** The own step to offer in `weightUnit`, null when there is none. */
  readonly ownWeightStep: number | null;
  readonly distanceUnit: DistanceUnit;
  readonly restSec: number;
  readonly timerMode: SetTimerMode;
};

/** No step is chosen and none is offered: what a change of the unit leaves. */
export const NO_WEIGHT_STEP = {
  weightStep: null,
  ownWeightStep: null,
  usesOwnWeightStep: false,
  weightStepUnit: null,
} as const satisfies Partial<ExerciseSettings>;

/** The steps of the row while the exercise is in `unit`: none when they are in the other one. */
const stepsIn = (
  { weightStepUnit, weightStep, ownWeightStep, usesOwnWeightStep }: ExerciseSettings,
  unit: WeightUnit,
) => (weightStepUnit === unit ? { weightStep, ownWeightStep, usesOwnWeightStep } : NO_WEIGHT_STEP);

export const resolveSettings = (
  settings: ExerciseSettings,
  defaults: SettingDefaults,
): ResolvedSettings => {
  const weightUnit = settings.weightUnit ?? defaults.weightUnit;
  const { weightStep, ownWeightStep, usesOwnWeightStep } = stepsIn(settings, weightUnit);
  return {
    weightUnit,
    weightStep:
      (usesOwnWeightStep ? ownWeightStep : weightStep) ??
      defaultWeightStep(settings.equipment, weightUnit),
    ownWeightStep,
    distanceUnit: settings.distanceUnit ?? defaults.distanceUnit,
    restSec: settings.restSec ?? defaults.defaultRestSec,
    timerMode: settings.timerMode ?? DEFAULT_SET_TIMER_MODE,
  };
};

/** One of the offered steps is chosen; an own step in the same unit stays. */
export const withWeightStep = <S extends ExerciseSettings>(
  settings: S,
  step: number,
  unit: WeightUnit,
): S => ({
  ...settings,
  weightStep: step,
  ownWeightStep: stepsIn(settings, unit).ownWeightStep,
  usesOwnWeightStep: false,
  weightStepUnit: unit,
});

/** The own step is chosen: a new one, or the one that is there. */
export const withOwnWeightStep = <S extends ExerciseSettings>(
  settings: S,
  step: number,
  unit: WeightUnit,
): S => ({
  ...settings,
  weightStep: null,
  ownWeightStep: step,
  usesOwnWeightStep: true,
  weightStepUnit: unit,
});

/** The own step is emptied: there is none to offer, and the equipment's applies if it was chosen. */
export const withoutOwnWeightStep = <S extends ExerciseSettings>(settings: S): S => ({
  ...settings,
  ownWeightStep: null,
  usesOwnWeightStep: false,
});

/** No equipment is chosen; the own one's name stays. */
export const NO_EQUIPMENT = {
  equipment: null,
  usesOwnEquipment: false,
} as const satisfies Partial<ExerciseSettings>;

/** A change of the equipment returns the step to the equipment's; the own one stays to choose. */
const STEP_OF_EQUIPMENT = { weightStep: null, usesOwnWeightStep: false } as const;

/** Another equipment is chosen, or none; the own one's name stays. */
export const withEquipment = <S extends ExerciseSettings>(
  settings: S,
  equipment: Equipment | null,
): S => ({ ...settings, ...STEP_OF_EQUIPMENT, ...NO_EQUIPMENT, equipment });

/** The own equipment is chosen: a new name, or the one that is there. */
export const withOwnEquipment = <S extends ExerciseSettings>(settings: S, name: string): S => ({
  ...settings,
  ...STEP_OF_EQUIPMENT,
  equipment: null,
  ownEquipment: name,
  usesOwnEquipment: true,
});

/** The own equipment's name is emptied: there is none to offer, and nothing is chosen if it was. */
export const withoutOwnEquipment = <S extends ExerciseSettings>(settings: S): S => ({
  ...settings,
  ...(settings.usesOwnEquipment ? { ...STEP_OF_EQUIPMENT, ...NO_EQUIPMENT } : {}),
  ownEquipment: null,
});

/** The set timer does `mode`; the one it already does changes nothing. */
export const withTimerMode = <S extends ExerciseSettings>(
  settings: S,
  mode: SetTimerMode,
  defaults: SettingDefaults,
): S =>
  resolveSettings(settings, defaults).timerMode === mode
    ? settings
    : { ...settings, timerMode: mode };
