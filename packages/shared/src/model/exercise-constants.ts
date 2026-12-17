// Exercise domain constants the catalog source uses: types, equipment, the fixed muscle list.

export const EXERCISE_TYPE = {
  WeightReps: 'weight_reps',
  Bodyweight: 'bodyweight',
  Time: 'time',
} as const;
export type ExerciseType = (typeof EXERCISE_TYPE)[keyof typeof EXERCISE_TYPE];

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

export const EXERCISE_NAME_MAX_LENGTH = 80;
