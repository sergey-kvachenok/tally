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
export type CardioField = (typeof CARDIO_FIELD)[keyof typeof CARDIO_FIELD];

/** What the timer of a timed set does at 0 (requirements 5.4): ends the set, or counts on. */
export const SET_TIMER_MODE = { Planned: 'planned', UntilStopped: 'until_stopped' } as const;
export type SetTimerMode = (typeof SET_TIMER_MODE)[keyof typeof SET_TIMER_MODE];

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
/** An own group, for example «Мои базовые» (requirements 2.2). */
export const GROUP_NAME_MAX_LENGTH = 24;
/** An own piece of equipment, for example «Смит» (requirements 2.3 «Снаряд»). */
export const EQUIPMENT_NAME_MAX_LENGTH = 24;

/** The least each value of a set may be (requirements 4.6 «Ввод с клавиатуры»); a distance may be 0. */
export const REPS_MIN = 1;
export const SET_TIME_MIN_SEC = 5;

/** One tap of − or + on them (requirements 4.6 «Шаги кнопок»); a weight's is the weight step. */
export const REPS_STEP = 1;
export const SET_TIME_STEP_SEC = 5;
export const CARDIO_TIME_STEP_SEC = 60;
export const DISTANCE_STEP = 0.5;

/** A distance read in another unit is a multiple of this (requirements 3.2 «Единицы»). */
export const DISTANCE_PRECISION = 0.1;

/** The decimals of a stored number that has a unit: a weight, a weight step, a distance. */
export const MEASURE_SCALE = 2;

// The bounds of requirements 2.3; of a number that has a unit: measure-bounds.ts. A whole exercise at
// its bounds fits into one command of the server's size cap (commands.md, "Envelope").

/** The least weight step. */
export const WEIGHT_STEP_MIN = 0.01;
export const REPS_MAX = 9_999;
export const SET_TIME_MAX_SEC = 86_400;
export const EXERCISE_SETS_MAX = 50;
export const EXERCISE_NOTE_MAX_LENGTH = 2_000;
