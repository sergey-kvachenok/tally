// Exercise domain constants: types, equipment, the fixed muscle list, weight steps.
// Check constraints in supabase/migrations mirror these values; a schema test keeps them equal.

export const EXERCISE_TYPE = {
  WeightReps: 'weight_reps',
  Bodyweight: 'bodyweight',
  Time: 'time',
} as const;
export type ExerciseType = (typeof EXERCISE_TYPE)[keyof typeof EXERCISE_TYPE];
export const DEFAULT_EXERCISE_TYPE: ExerciseType = EXERCISE_TYPE.WeightReps;

export const EQUIPMENT = {
  Barbell: 'barbell',
  Dumbbell: 'dumbbell',
  Machine: 'machine',
  Cable: 'cable',
  Kettlebell: 'kettlebell',
  Bodyweight: 'bodyweight',
  Other: 'other',
} as const;
export type Equipment = (typeof EQUIPMENT)[keyof typeof EQUIPMENT];

/** The fixed list of ~12 muscle groups: one model for the library filter and the muscle map. */
export const MUSCLE_GROUP = {
  Chest: 'chest',
  UpperBack: 'upper_back',
  Lats: 'lats',
  Shoulders: 'shoulders',
  Biceps: 'biceps',
  Triceps: 'triceps',
  Forearms: 'forearms',
  Core: 'core',
  Quads: 'quads',
  Hamstrings: 'hamstrings',
  Glutes: 'glutes',
  Calves: 'calves',
} as const;
export type MuscleGroup = (typeof MUSCLE_GROUP)[keyof typeof MUSCLE_GROUP];
export const MUSCLE_GROUPS = Object.values(MUSCLE_GROUP) as readonly MuscleGroup[];

export const MUSCLE_ROLE = { Primary: 'primary', Secondary: 'secondary' } as const;
export type MuscleRole = (typeof MUSCLE_ROLE)[keyof typeof MUSCLE_ROLE];

/** Weight step chips. A step belongs to a unit (2.5 kg or 5 lb) and is never converted. */
export const WEIGHT_STEPS_KG = [0.5, 1, 2, 2.5, 5] as const;
export const WEIGHT_STEPS_LB = [1, 2.5, 5, 10] as const;

/** Default step by equipment (requirements "Weight step"): barbell 2.5, dumbbell 2, machine 5, else 2.5. */
export const DEFAULT_STEP_KG_BY_EQUIPMENT: Readonly<Record<Equipment, number>> = {
  barbell: 2.5,
  dumbbell: 2,
  machine: 5,
  cable: 2.5,
  kettlebell: 2.5,
  bodyweight: 2.5,
  other: 2.5,
};
export const DEFAULT_STEP_LB_BY_EQUIPMENT: Readonly<Record<Equipment, number>> = {
  barbell: 5,
  dumbbell: 5,
  machine: 10,
  cable: 5,
  kettlebell: 5,
  bodyweight: 5,
  other: 5,
};

export const EXERCISE_NAME_MAX_LENGTH = 80;
/**
 * An own exercise's name as UpsertExercise writes it (decision of the author: fits a card in
 * three lines at the smallest readable size). Rows written before keep up to 80.
 */
export const OWN_EXERCISE_NAME_MAX_LENGTH = 60;
export const EXERCISE_DESCRIPTION_MAX_LENGTH = 2000;
