import { z } from 'zod';

import { exerciseNameSchema } from './catalog';
import { cardioFlagsOf, cardioFlagsShape } from './cardio-fields';
import { DISTANCE_UNIT, WEIGHT_UNIT } from './constants';
import {
  EQUIPMENT,
  EQUIPMENT_NAME_MAX_LENGTH,
  EXERCISE_NOTE_MAX_LENGTH,
  EXERCISE_SETS_MAX,
  EXERCISE_TYPE,
  MUSCLE_GROUP,
  REPS_MAX,
  REPS_MIN,
  SET_TIME_MAX_SEC,
  SET_TIME_MIN_SEC,
  SET_TIMER_MODE,
  MEASURE_SCALE,
  WEIGHT_STEP_MIN,
} from './exercise-constants';
import {
  ADDED_WEIGHT_MAX,
  DISTANCE_MAX,
  mostInAnyUnit,
  WEIGHT_MAX,
  WEIGHT_STEP_MAX,
} from './measure-bounds';
import { restSecondsSchema, uuidSchema } from './row-fields';
import type { RowRule } from './table-shape/row-rules';
import {
  decimalBetweenSchema,
  filledTextSchema,
  wholeBetweenSchema,
} from './table-shape/scalar-domain';

// The user's own exercise and its sets as they are stored (requirements 2.3). An empty value is
// null. What an exercise of each type records and has (exercise/recorded-form.ts), and the bound of a
// number in its own unit (exercise/exercise-type.ts), are the commands' rules: a field alone holds the
// most of any unit.

const WRONG_VALUE_MESSAGE = {
  EquipmentName: 'wrong_equipment_name',
  Note: 'wrong_note',
  Weight: 'wrong_weight',
  Distance: 'wrong_distance',
  WeightStep: 'wrong_weight_step',
  Reps: 'wrong_reps',
  Time: 'wrong_time',
  Position: 'wrong_position',
  WorkoutCount: 'wrong_workout_count',
} as const;

const INT32_MAX = 2_147_483_647;

const weightStepSchema = decimalBetweenSchema(
  { min: WEIGHT_STEP_MIN, max: mostInAnyUnit(WEIGHT_STEP_MAX), scale: MEASURE_SCALE },
  WRONG_VALUE_MESSAGE.WeightStep,
);

/**
 * The settings of an exercise in the library: its own values over what applies without them (an empty
 * unit or rest follows the app's settings, an empty step the equipment, an empty timer mode is the
 * planned one: exercise/exercise-settings.ts). The edits of a catalog exercise reuse this shape.
 */
export const exerciseSettingsShape = {
  /** What a cardio exercise records; none of them: nothing of its own. */
  ...cardioFlagsShape,
  /** The chosen equipment; empty when none is, or when the own one is (usesOwnEquipment). */
  equipment: z.enum(EQUIPMENT).nullable(),
  /** The own equipment's name; kept while another one is chosen. */
  ownEquipment: filledTextSchema(
    { maxLength: EQUIPMENT_NAME_MAX_LENGTH },
    WRONG_VALUE_MESSAGE.EquipmentName,
  ).nullable(),
  usesOwnEquipment: z.boolean(),
  weightUnit: z.enum(WEIGHT_UNIT).nullable(),
  /** The chosen one of the offered steps; empty when none is, or when the own one is. */
  weightStep: weightStepSchema.nullable(),
  /** The own step; kept while another one is chosen. */
  ownWeightStep: weightStepSchema.nullable(),
  usesOwnWeightStep: z.boolean(),
  /** The unit both steps are in: they say nothing in the other one. */
  weightStepUnit: z.enum(WEIGHT_UNIT).nullable(),
  distanceUnit: z.enum(DISTANCE_UNIT).nullable(),
  timerMode: z.enum(SET_TIMER_MODE).nullable(),
  restSec: restSecondsSchema.nullable(),
  note: filledTextSchema(
    { maxLength: EXERCISE_NOTE_MAX_LENGTH },
    WRONG_VALUE_MESSAGE.Note,
  ).nullable(),
};
export type ExerciseSettings = z.infer<z.ZodObject<typeof exerciseSettingsShape>>;

export const EXERCISE_SETTINGS_RULES: readonly RowRule<keyof ExerciseSettings>[] = [
  { when: 'usesOwnEquipment', field: 'ownEquipment', must: 'set' },
  { when: 'usesOwnEquipment', field: 'equipment', must: 'empty' },
  { when: 'usesOwnWeightStep', field: 'ownWeightStep', must: 'set' },
  { when: 'usesOwnWeightStep', field: 'weightStep', must: 'empty' },
  { when: 'weightStep', field: 'weightStepUnit', must: 'set' },
  { when: 'ownWeightStep', field: 'weightStepUnit', must: 'set' },
];

/** The settings of an exercise nobody set (requirements 2.3 «Новое упражнение без настроек»). */
export const EMPTY_EXERCISE_SETTINGS: ExerciseSettings = {
  ...cardioFlagsOf([]),
  equipment: null,
  ownEquipment: null,
  usesOwnEquipment: false,
  weightUnit: null,
  weightStep: null,
  ownWeightStep: null,
  usesOwnWeightStep: false,
  weightStepUnit: null,
  distanceUnit: null,
  timerMode: null,
  restSec: null,
  note: null,
};

/** The numbers of a planned set; a weight and a distance keep the unit they were entered in (requirements 3.2). */
export const setValuesShape = {
  /** The weight, or the added weight of a bodyweight set, which may be below 0. */
  weight: decimalBetweenSchema(
    {
      min: -mostInAnyUnit(ADDED_WEIGHT_MAX),
      max: mostInAnyUnit(WEIGHT_MAX),
      scale: MEASURE_SCALE,
    },
    WRONG_VALUE_MESSAGE.Weight,
  ).nullable(),
  weightUnit: z.enum(WEIGHT_UNIT).nullable(),
  distance: decimalBetweenSchema(
    { min: 0, max: mostInAnyUnit(DISTANCE_MAX), scale: MEASURE_SCALE },
    WRONG_VALUE_MESSAGE.Distance,
  ).nullable(),
  distanceUnit: z.enum(DISTANCE_UNIT).nullable(),
  reps: wholeBetweenSchema({ min: REPS_MIN, max: REPS_MAX }, WRONG_VALUE_MESSAGE.Reps).nullable(),
  timeSec: wholeBetweenSchema(
    { min: SET_TIME_MIN_SEC, max: SET_TIME_MAX_SEC },
    WRONG_VALUE_MESSAGE.Time,
  ).nullable(),
};
export type SetValues = z.infer<z.ZodObject<typeof setValuesShape>>;

/** A planned set as the set editor holds it: a change of an earlier set passes by a customized one. */
export const plannedSetShape = {
  id: uuidSchema,
  ...setValuesShape,
  /** The user changed this set by itself (requirements 4.6). */
  isCustomized: z.boolean(),
};
export type PlannedSet = z.infer<z.ZodObject<typeof plannedSetShape>>;

const plannedSetSchema = z.object(plannedSetShape);
/** Of the stored row of a set, what the set editor holds. */
export const plannedSetOf = (row: PlannedSet): PlannedSet => plannedSetSchema.parse(row);

export const PLANNED_SET_RULES: readonly RowRule<keyof PlannedSet>[] = [
  { when: 'weight', field: 'weightUnit', must: 'set' },
  { when: 'weightUnit', field: 'weight', must: 'set' },
  { when: 'distance', field: 'distanceUnit', must: 'set' },
  { when: 'distanceUnit', field: 'distance', must: 'set' },
];

/** The finished workouts that had an exercise (requirements 3.2); known without a network. */
export const workoutCountSchema = wholeBetweenSchema(
  { min: 0, max: INT32_MAX },
  WRONG_VALUE_MESSAGE.WorkoutCount,
);

export const exerciseSchema = z.object({
  id: uuidSchema,
  userId: uuidSchema,
  name: exerciseNameSchema,
  type: z.enum(EXERCISE_TYPE),
  muscleGroup: z.enum(MUSCLE_GROUP).nullable(),
  ...exerciseSettingsShape,
  workoutCount: workoutCountSchema,
});
export type Exercise = z.infer<typeof exerciseSchema>;

/** What the form of an exercise edits of its row: the account and the number of workouts are not the form's. */
export const editedExerciseSchema = exerciseSchema.omit({ userId: true, workoutCount: true });

/** What is said of an exercise whoever made it, the user or the catalog. */
export type ExerciseFields = Omit<z.infer<typeof editedExerciseSchema>, 'id'>;

/** The stored row of a planned set, with the field that names its `parent`; its place counts from 0. */
export const setRowSchemaOf = <P extends z.ZodRawShape>(parent: P) =>
  z.object({
    id: uuidSchema,
    userId: uuidSchema,
    ...parent,
    position: wholeBetweenSchema(
      { min: 0, max: EXERCISE_SETS_MAX - 1 },
      WRONG_VALUE_MESSAGE.Position,
    ),
    ...z.object(plannedSetShape).omit({ id: true }).shape,
  });

/** A set of an own exercise. */
export const exerciseSetSchema = setRowSchemaOf({ exerciseId: uuidSchema });
export type ExerciseSet = z.infer<typeof exerciseSetSchema>;
