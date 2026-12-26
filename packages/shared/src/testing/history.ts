import { namedExerciseOf } from '../model/named-exercise';
import { TABLE_NAME } from '../model/row-change-tables';
import type { CardSettings, Workout, WorkoutSet } from '../model/workout';
import { TEST_NOW } from './clock';
import { testUuid } from './ids';
import type { MemorySeed } from './memory-store';
import { makeFinishedWorkout, makeWorkoutExercise, makeWorkoutSet } from './rows';

/** An exercise of a workout that is over. */
export type PastCard = {
  /** Its id in the library (namedExerciseOf). */
  readonly key: string;
  readonly isOwn?: boolean;
  /** What of its card is not as makeWorkoutExercise has it. */
  readonly settings?: Partial<CardSettings>;
  /** Its sets by their places, each done when nothing else is said; null: a place without a set. */
  readonly sets: readonly (Partial<WorkoutSet> | null)[];
};
export type PastWorkout = {
  readonly workout?: Partial<Workout>;
  readonly cards: readonly PastCard[];
};

/** The ids of a workout, of its cards and of their sets are apart from those of every other row of the tests. */
const FIRST_ID = 8_000_000;
const IDS_PER_WORKOUT = 1_000;
const IDS_PER_CARD = 100;

/** The id of the workout at `n` of a history. */
export const pastWorkoutId = (n: number): string => testUuid(FIRST_ID + n * IDS_PER_WORKOUT);

/** The rows of finished workouts, in the order they are given; the first has the number `from`. */
export const makeHistory = (past: readonly PastWorkout[], from = 0): MemorySeed => {
  const workouts = past.map(({ workout, cards }, at) => {
    const id = pastWorkoutId(from + at);
    const firstCard = FIRST_ID + (from + at) * IDS_PER_WORKOUT + IDS_PER_CARD;
    return {
      row: makeFinishedWorkout({ id, ...workout }),
      cards: cards.map(({ key, isOwn = false, settings, sets }, position) => {
        const n = firstCard + position * IDS_PER_CARD;
        const card = makeWorkoutExercise({
          id: testUuid(n),
          workoutId: id,
          position,
          ...namedExerciseOf(key, isOwn),
          ...settings,
        });
        return {
          card,
          sets: sets.flatMap((set, place) =>
            set === null
              ? []
              : makeWorkoutSet({
                  id: testUuid(n + 1 + place),
                  workoutExerciseId: card.id,
                  position: place,
                  doneAt: TEST_NOW,
                  ...set,
                }),
          ),
        };
      }),
    };
  });
  const cards = workouts.flatMap((workout) => workout.cards);
  return {
    [TABLE_NAME.Workouts]: workouts.map(({ row }) => row),
    [TABLE_NAME.WorkoutExercises]: cards.map(({ card }) => card),
    [TABLE_NAME.WorkoutSets]: cards.flatMap(({ sets }) => sets),
  };
};
