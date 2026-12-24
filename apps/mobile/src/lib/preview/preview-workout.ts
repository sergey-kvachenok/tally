import { cardSettingsOf } from '@tally/shared/workout';
import { TABLE_NAME, WEIGHT_UNIT } from '@tally/shared/model';
import {
  makeExercise,
  makeSettings,
  makeWorkout,
  makeWorkoutExercise,
  makeWorkoutSet,
  type MemorySeed,
  testUuid,
} from '@tally/shared/testing';

import { PREVIEW_CATALOG, PREVIEW_WORKOUT, type PreviewWorkout } from './preview-query';

/** How long the workout of a preview runs when it opens. */
const RUNS_FOR_MS = (12 * 60 + 34) * 1000;

type Card = {
  readonly exerciseSlug: string;
  /** The weight and the repetitions of each set. */
  readonly sets: readonly (readonly [number | null, number | null])[];
  /** How many of them are done. */
  readonly done: number;
};

const SQUAT = PREVIEW_CATALOG.Squat;
const EIGHT = [80, 8] as const;
const DEADLIFT = PREVIEW_CATALOG.Untouched;

const CARDS: Readonly<Record<PreviewWorkout, readonly Card[]>> = {
  [PREVIEW_WORKOUT.None]: [],
  [PREVIEW_WORKOUT.Empty]: [],
  [PREVIEW_WORKOUT.First]: [
    { exerciseSlug: SQUAT, sets: [EIGHT, EIGHT, EIGHT, EIGHT, EIGHT], done: 0 },
  ],
  [PREVIEW_WORKOUT.Middle]: [
    { exerciseSlug: SQUAT, sets: [EIGHT, EIGHT, EIGHT, EIGHT, EIGHT], done: 2 },
  ],
  [PREVIEW_WORKOUT.Last]: [
    { exerciseSlug: SQUAT, sets: [EIGHT, EIGHT, EIGHT, EIGHT, EIGHT], done: 4 },
  ],
  [PREVIEW_WORKOUT.Unfilled]: [{ exerciseSlug: SQUAT, sets: [[null, null]], done: 0 }],
  [PREVIEW_WORKOUT.Several]: [
    { exerciseSlug: SQUAT, sets: [EIGHT, EIGHT, EIGHT], done: 3 },
    {
      exerciseSlug: DEADLIFT,
      sets: [
        [100, 5],
        [100, 5],
        [100, 5],
      ],
      done: 1,
    },
    {
      exerciseSlug: PREVIEW_CATALOG.Edited,
      sets: [
        [80, 5],
        [90, 5],
      ],
      done: 0,
    },
  ],
};

const SETTINGS = cardSettingsOf(makeExercise({ weightUnit: WEIGHT_UNIT.Kg }), makeSettings());

const FIRST_CARD_ID = 300;
const FIRST_SET_ID = 320;
/** The sets of a card have ids of their own ten. */
const SET_IDS_PER_CARD = 10;

/** The rows of the running workout of a preview, which began a while before `now`. */
export const previewWorkoutSeed = (workout: PreviewWorkout, now: Date): MemorySeed => {
  if (workout === PREVIEW_WORKOUT.None) return {};
  const cards = CARDS[workout].map((card, position) => ({
    ...card,
    position,
    id: testUuid(FIRST_CARD_ID + position),
  }));
  return {
    [TABLE_NAME.Workouts]: [
      makeWorkout({ startedAt: new Date(now.getTime() - RUNS_FOR_MS).toISOString() }),
    ],
    [TABLE_NAME.WorkoutExercises]: cards.map(({ id, position, exerciseSlug }) =>
      makeWorkoutExercise({ id, position, exerciseSlug, exerciseId: null, ...SETTINGS }),
    ),
    [TABLE_NAME.WorkoutSets]: cards.flatMap(({ id, position: place, sets, done }) =>
      sets.map(([weight, reps], position) =>
        makeWorkoutSet({
          id: testUuid(FIRST_SET_ID + place * SET_IDS_PER_CARD + position),
          workoutExerciseId: id,
          position,
          weight,
          reps,
          doneAt: position < done ? now.toISOString() : null,
        }),
      ),
    ),
  };
};
