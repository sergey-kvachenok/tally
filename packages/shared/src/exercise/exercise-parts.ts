import { CARDIO_FLAG } from '../model/cardio-fields';
import type { ExerciseSettings } from '../model/exercise';
import type { MuscleGroup } from '../model/exercise-constants';
import { NO_EQUIPMENT, NO_WEIGHT_STEP } from './exercise-settings';
import {
  hasDistance,
  hasEquipment,
  hasMuscleGroup,
  hasTime,
  hasWeight,
  isCardio,
  type Recording,
} from './exercise-type';

/** The fields of an exercise beside its name and its type. */
export type PartFields = ExerciseSettings & { readonly muscleGroup: MuscleGroup | null };

export type ExercisePart = {
  /** Which exercises have it. */
  readonly isOf: (exercise: Recording) => boolean;
  readonly fields: readonly (keyof PartFields)[];
};

const keysOf = <T extends Partial<PartFields>>(values: T) =>
  Object.keys(values) as (keyof T & keyof PartFields)[];

/** What only some exercises have, and the fields that hold it (requirements 2.1-2.3). */
export const EXERCISE_PART = {
  MuscleGroup: { isOf: hasMuscleGroup, fields: ['muscleGroup'] },
  CardioFields: { isOf: isCardio, fields: Object.values(CARDIO_FLAG) },
  /** Which equipment is chosen, or that none is. */
  Equipment: { isOf: hasEquipment, fields: keysOf(NO_EQUIPMENT) },
  /** The name of the own one, there to choose also while it is not chosen. */
  OwnEquipment: { isOf: hasEquipment, fields: ['ownEquipment'] },
  Weight: { isOf: hasWeight, fields: ['weightUnit', ...keysOf(NO_WEIGHT_STEP)] },
  Distance: { isOf: hasDistance, fields: ['distanceUnit'] },
  Timer: { isOf: hasTime, fields: ['timerMode'] },
} as const satisfies Readonly<Record<string, ExercisePart>>;

/**
 * The exercise under its type as a form has it: no equipment is chosen when the type has none. All else
 * stays, the own equipment's name too, for another type to find.
 */
export const withEquipmentOfType = <E extends ExerciseSettings & Pick<Recording, 'type'>>(
  exercise: E,
): E => (hasEquipment(exercise) ? exercise : { ...exercise, ...NO_EQUIPMENT });

/** The `fields` of `from`, and nothing else of it. */
export const picked = <T extends object>(from: T, fields: readonly (keyof T)[]): Partial<T> =>
  Object.fromEntries(fields.map((field) => [field, from[field]])) as Partial<T>;
