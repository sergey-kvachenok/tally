import {
  isoAfter,
  makeSet,
  makeSettings,
  makeWorkout,
  makeWorkoutExercise,
  type MemorySeed,
  testUuid,
} from '@tally/shared/testing';
import type { WorkoutSet } from '@tally/shared/model';

import { PREVIEW_EXERCISE as E, previewLibrary } from './preview-catalog';
import { PREVIEW_SCENARIO as S, type PreviewParams } from './preview-params';

// The workout a preview shows: last week's finished workout (the placeholders' history) and a
// running one whose rows depend on the scenario. Times are relative to `now`, the clock given.

const PREVIEW_WORKOUT_ID = testUuid(9100);
const HISTORY_ID = testUuid(9101);
const CARDS = [E.Squat, E.Bench, E.Rdl, E.Plank];
const cardId = (i: number, workout: string) =>
  testUuid(workout === HISTORY_ID ? 9200 + i : 9300 + i);

type Values = Partial<WorkoutSet>;
const done = (weightKg: number | null, reps: number | null, more: Values = {}): Values => ({
  status: 'done',
  weightKg,
  reps,
  inputValue: weightKg,
  ...more,
});

/** Last time: what every placeholder of the running workout comes from. */
const HISTORY: readonly (readonly Values[])[] = [
  [done(60, 8, { setType: 'warmup' }), done(100, 10), done(100, 10), done(100, 9)],
  [done(80, 8), done(80, 8), done(80, 7)],
  [done(95, 10), done(95, 10), done(95, 10)],
  [
    done(null, null, { seconds: 60 }),
    done(null, null, { seconds: 60 }),
    done(null, null, { seconds: 55 }),
  ],
];

const SCENARIO_ROWS: Readonly<
  Partial<Record<PreviewParams['scenario'], readonly (readonly Values[])[]>>
> = {
  [S.Done]: [
    [done(60, 5, { setType: 'warmup' }), done(100, 10, { rpe: 8 }), done(102.5, 8), {}],
    [{}, {}, {}],
    [{}, {}, {}],
    [{}, {}, {}],
  ],
  [S.Skipped]: [
    [done(100, 10), done(100, 9), done(100, 8)],
    [{}, {}, {}],
    [{}, {}, {}],
    [{}, {}, {}],
  ],
};

const runningRows = (params: PreviewParams, now: string): readonly (readonly Values[])[] => {
  if (params.scenario === S.Timed) {
    return [
      [done(100, 10), done(100, 10), done(100, 9)],
      [done(80, 8), done(80, 8), done(80, 8)],
      [done(95, 10), done(95, 10), done(95, 10)],
      [{ startedAt: isoAfter(now, -47) }, {}, {}],
    ];
  }
  return (
    SCENARIO_ROWS[params.scenario] ?? [
      [{}, {}, {}, {}],
      [{}, {}, {}],
      [{}, {}, {}],
      [{}, {}, {}],
    ]
  );
};

const cardsOf = (
  workoutId: string,
  rows: readonly (readonly Values[])[],
  at: string,
  skippedIndex: number | null,
) =>
  CARDS.map((exercise, i) => {
    const id = cardId(i, workoutId);
    const skipped = i === skippedIndex;
    const card = makeWorkoutExercise({
      id,
      workoutId,
      exerciseId: exercise.id,
      position: i,
      ...(skipped ? { status: 'skipped', skippedAt: at } : {}),
    });
    const sets = (rows[i] ?? []).map((values, n) =>
      makeSet({
        id: testUuid((workoutId === HISTORY_ID ? 9400 : 9500) + i * 10 + n),
        workoutExerciseId: id,
        setNo: n + 1,
        weightKg: null,
        reps: null,
        inputValue: null,
        plannedWeightKg: null,
        plannedReps: null,
        doneAt: values.status === 'done' ? at : null,
        ...values,
      }),
    );
    return { card, sets };
  });

/** The memory seed of the preview at `now`. */
export const previewSeed = (params: PreviewParams, now: string): MemorySeed => {
  const lastWeek = isoAfter(now, -7 * 24 * 3600);
  const history = cardsOf(HISTORY_ID, HISTORY, lastWeek, null);
  const running = cardsOf(
    PREVIEW_WORKOUT_ID,
    runningRows(params, now),
    isoAfter(now, -300),
    params.scenario === S.Skipped ? 1 : null,
  );
  return {
    user_settings: [makeSettings({ theme: params.theme, themeMode: params.mode })],
    user_exercises: previewLibrary(),
    workouts: [
      makeWorkout({
        id: HISTORY_ID,
        startedAt: lastWeek,
        finishedAt: isoAfter(lastWeek, 3600),
        finishKind: 'manual',
      }),
      makeWorkout({ id: PREVIEW_WORKOUT_ID, startedAt: isoAfter(now, -32 * 60 - 14) }),
    ],
    workout_exercises: [...history, ...running].map((c) => c.card),
    sets: [...history, ...running].flatMap((c) => c.sets),
  };
};
