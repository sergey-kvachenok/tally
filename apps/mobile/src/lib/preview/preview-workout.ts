import { cardSettingsOf, localDayOf } from '@tally/shared/workout';
import { namedExerciseOf, TABLE_NAME, WEIGHT_UNIT } from '@tally/shared/model';
import {
  makeExercise,
  makeSettings,
  makeWorkout,
  makeWorkoutExercise,
  makeWorkoutSet,
  type MemorySeed,
  testUuid,
} from '@tally/shared/testing';

import { systemZone } from '../runtime/system-clock';
import {
  PREVIEW_CATALOG,
  PREVIEW_EXERCISE,
  PREVIEW_WORKOUT,
  type PreviewWorkout,
} from './preview-query';

/** How long the workout of a preview runs when it opens. */
const RUNS_FOR_MS = (12 * 60 + 34) * 1000;

type Card = {
  /** Its id in the library (namedExerciseOf). */
  readonly exercise: string;
  readonly isOwn?: boolean;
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
    { exercise: SQUAT, sets: [EIGHT, EIGHT, EIGHT, EIGHT, EIGHT], done: 0 },
  ],
  [PREVIEW_WORKOUT.Middle]: [
    { exercise: SQUAT, sets: [EIGHT, EIGHT, EIGHT, EIGHT, EIGHT], done: 2 },
  ],
  [PREVIEW_WORKOUT.Last]: [{ exercise: SQUAT, sets: [EIGHT, EIGHT, EIGHT, EIGHT, EIGHT], done: 4 }],
  [PREVIEW_WORKOUT.Unfilled]: [{ exercise: SQUAT, sets: [[null, null]], done: 0 }],
  [PREVIEW_WORKOUT.Own]: [
    { exercise: PREVIEW_EXERCISE.InGroup, isOwn: true, sets: [EIGHT, EIGHT, EIGHT], done: 2 },
  ],
  [PREVIEW_WORKOUT.Several]: [
    { exercise: SQUAT, sets: [EIGHT, EIGHT, EIGHT], done: 3 },
    {
      exercise: DEADLIFT,
      sets: [
        [100, 5],
        [100, 5],
        [100, 5],
      ],
      done: 1,
    },
    {
      exercise: PREVIEW_CATALOG.Edited,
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
  const startedAt = new Date(now.getTime() - RUNS_FOR_MS);
  return {
    [TABLE_NAME.Workouts]: [
      makeWorkout({
        startedAt: startedAt.toISOString(),
        localDay: localDayOf(startedAt, systemZone),
      }),
    ],
    [TABLE_NAME.WorkoutExercises]: cards.map(({ id, position, exercise, isOwn = false }) =>
      makeWorkoutExercise({ id, position, ...namedExerciseOf(exercise, isOwn), ...SETTINGS }),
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
