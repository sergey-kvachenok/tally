import { type Recording, SET_FIELDS, setFieldsOf } from '../exercise/exercise-type';
import { strongestOf } from '../exercise/main-measure';
import { inPlaceOrder } from '../exercise/place-order';
import type { SetValues } from '../model/exercise';
import { TABLE_NAME } from '../model/row-change-tables';
import type { Workout, WorkoutExercise, WorkoutSet } from '../model/workout';
import { isDone, withUnits } from './card-sets';

// «Прошлый раз» and «Лучший раз» (requirements 3.2, 7.3): which times an exercise was done count, and
// which of them is the last and which the best. A time is a card of a finished workout.

const WORKOUT_FIELDS = ['localDay', 'startedAt'] as const satisfies readonly (keyof Workout)[];
const CARD_FIELDS = [
  'id',
  'position',
  'type',
  'weightUnit',
  'distanceUnit',
] as const satisfies readonly (keyof WorkoutExercise)[];
const DONE_SET_FIELDS = [
  'id',
  'position',
  ...SET_FIELDS,
  'doneAt',
] as const satisfies readonly (keyof WorkoutSet)[];

/** What is read of the history of an exercise, a row for each set: the tables and their fields. */
export const PAST_SET = {
  workout: { table: TABLE_NAME.Workouts, fields: WORKOUT_FIELDS },
  card: { table: TABLE_NAME.WorkoutExercises, fields: CARD_FIELDS },
  set: { table: TABLE_NAME.WorkoutSets, fields: DONE_SET_FIELDS },
} as const;

/** A set of the exercise in a finished workout, done or not, with its card and its workout. */
export type PastSet = {
  readonly workout: Pick<Workout, (typeof WORKOUT_FIELDS)[number]>;
  readonly card: Pick<WorkoutExercise, (typeof CARD_FIELDS)[number]>;
  readonly set: Pick<WorkoutSet, (typeof DONE_SET_FIELDS)[number]>;
};

/** A done set as it was recorded, and its place among the sets of its card. */
export type TimeSet = SetValues & { readonly position: number };

/** One time an exercise was done. */
export type PastTime = {
  /** The day of the workout. */
  readonly localDay: string;
  /** Its done sets, in their order; there is one. */
  readonly sets: readonly TimeSet[];
};

export type PastTimes = { readonly best: PastTime | null; readonly last: PastTime | null };

/** Of an exercise that was never done. */
export const NO_PAST_TIMES: PastTimes = { best: null, last: null };

type Card = Pick<PastSet, 'workout' | 'card'>;

/** Days and instants compare as their texts do. */
const compare = (a: string, b: string): number => (a === b ? 0 : a < b ? -1 : 1);

/** A later workout goes first, and in one workout the card that stands first. */
const latestFirst = (a: Card, b: Card): number =>
  compare(b.workout.localDay, a.workout.localDay) ||
  compare(b.workout.startedAt, a.workout.startedAt) ||
  inPlaceOrder(a.card, b.card);

/** The cards of the exercise under the type it has now, each with its done sets; the later first. */
const timesOf = (exercise: Recording, rows: readonly PastSet[]): readonly PastTime[] => {
  const cards = new Map<string, Card & { readonly sets: PastSet['set'][] }>();
  for (const { workout, card, set } of rows) {
    if (card.type !== exercise.type || !isDone(set)) continue;
    const known = cards.get(card.id);
    if (known === undefined) cards.set(card.id, { workout, card, sets: [set] });
    else known.sets.push(set);
  }
  return [...cards.values()].sort(latestFirst).map(({ workout, card, sets }) => ({
    localDay: workout.localDay,
    sets: sets
      .sort(inPlaceOrder)
      .map((set) => ({ ...withUnits(card, set), position: set.position })),
  }));
};

/** Whether a set of the time has a number the exercise records now. */
const saysSomething =
  (exercise: Recording) =>
  ({ sets }: PastTime): boolean =>
    sets.some((set) => setFieldsOf(exercise).some((field) => set[field] !== null));

/**
 * The best and the last time of an exercise, from every set of it in the history. A time under another type
 * is neither (requirements 3.2 «Тип в истории»). The best has the strongest set by the main measure, and of
 * equal ones it is the later; there is none when no set has that measure. The last has at least one number
 * the exercise records now.
 */
export const pastTimesOf = (exercise: Recording, rows: readonly PastSet[]): PastTimes => {
  const times = timesOf(exercise, rows);
  let best: { readonly time: PastTime; readonly measure: number } | null = null;
  for (const time of times) {
    const measure = strongestOf(exercise, time.sets);
    if (measure !== null && (best === null || measure > best.measure)) best = { time, measure };
  }
  return { best: best?.time ?? null, last: times.find(saysSomething(exercise)) ?? null };
};

/** The sets of a time at their places; null: the set there was not done. */
export const setsInPlaces = <S extends Pick<TimeSet, 'position'>>(
  sets: readonly S[],
): readonly (S | null)[] => {
  const byPlace = new Map(sets.map((set) => [set.position, set]));
  return Array.from(
    { length: Math.max(-1, ...byPlace.keys()) + 1 },
    (_, at) => byPlace.get(at) ?? null,
  );
};
