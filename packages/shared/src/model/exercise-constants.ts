// Exercise domain constants (requirements 2): types, equipment, the fixed muscle list, limits.

/** In the order the library offers them (requirements 4.1). */
export const EXERCISE_TYPE = {
  WeightReps: 'weight_reps',
  Bodyweight: 'bodyweight',
  Time: 'time',
  Cardio: 'cardio',
} as const;
export type ExerciseType = (typeof EXERCISE_TYPE)[keyof typeof EXERCISE_TYPE];

/** What a set of a cardio exercise may record (requirements 2.1): each records at least one. */
export const CARDIO_FIELD = { Distance: 'distance', Time: 'time', Reps: 'reps' } as const;

/** The types whose exercises have equipment (requirements 2.3); no other type has any. */
export const EQUIPMENT_TYPE = {
  WeightReps: EXERCISE_TYPE.WeightReps,
} as const satisfies Partial<typeof EXERCISE_TYPE>;

/** The equipment an exercise of an EQUIPMENT_TYPE may have. */
export const EQUIPMENT = {
  Barbell: 'barbell',
  Dumbbell: 'dumbbell',
  Machine: 'machine',
  Cable: 'cable',
  Kettlebell: 'kettlebell',
} as const;
export type Equipment = (typeof EQUIPMENT)[keyof typeof EQUIPMENT];

/**
 * The muscle groups in the order of requirements 2.2, which is the order of the library's tiles and of
 * its search results: one model for the library filter and the muscle map.
 */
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

export const EXERCISE_NAME_MAX_LENGTH = 60;
/** An own piece of equipment, for example «Смит» (requirements 2.3 «Снаряд»). */
export const EQUIPMENT_NAME_MAX_LENGTH = 24;

/** The least each value of a set may be (requirements 4.6 «Ввод с клавиатуры»); weight has none. */
export const REPS_MIN = 1;
export const SET_TIME_MIN_SEC = 5;

/** The decimals of a stored weight and of a weight step. */
export const WEIGHT_SCALE = 2;

// Bounds the requirements do not give; the owner has not confirmed them yet. The upper ones are far
// above any real set, there only so that a slip of the keyboard is refused and a whole exercise fits
// into one command of the server's size cap (commands.md, "Envelope").

/** The least weight step above 0 (requirements 2.3 «Шаг веса») with the decimals of a weight. */
export const WEIGHT_STEP_MIN = 0.01;
export const WEIGHT_MAX = 9_999.99;
export const REPS_MAX = 9_999;
export const SET_TIME_MAX_SEC = 86_400;
export const EXERCISE_SETS_MAX = 50;
export const EXERCISE_NOTE_MAX_LENGTH = 2_000;
