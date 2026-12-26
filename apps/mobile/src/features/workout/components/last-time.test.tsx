import {
  EXERCISE_TYPE,
  LOCALE,
  namedExerciseOf,
  TABLE_NAME,
  WEIGHT_UNIT,
  WORKOUT_TEST_ID,
} from '@tally/shared/model';
import {
  makeCatalog,
  makeExercise,
  makeHistory,
  makeSettings,
  makeWorkout,
  makeWorkoutExercise,
  makeWorkoutSet,
  type PastCard,
  SQUAT,
  testUuid,
} from '@tally/shared/testing';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PART_TEST_ID } from '@/components/ui';
import { DOUBLE_TAP_MS } from '@/components/ui/use-one-at-a-time';
import { createSqliteReadModel } from '@/lib/db/sqlite-read-model';
import { failingDb } from '@/lib/db/testing/failing-db';
import { registerHistory } from '@/lib/store/history-reader';
import { openSettingsDb } from '@/lib/store/testing/harness';
import { type AppHarness, startAppHarness } from '@/testing/app-harness';
import { restartIds } from '@/testing/counted-ids';
import { mountWithToasts } from '@/testing/mount-with-toasts';
import type { Mounted } from '@/testing/render-harness';
import { gesturesOn } from '@/testing/screen-gestures';

import { forgetWorkoutUi } from '../hooks/workout-ui-store';
import { TodayScreen } from './today-screen';
import { WorkoutScreen } from './workout-screen';

// «Прошлый раз» on the open card (requirements 3.2, 5.2), over the real dispatcher and SQLite.

const reportError = vi.hoisted(() => vi.fn());
vi.mock('@/lib/errors/error-sink', async (original) => ({
  ...(await original<object>()),
  reportError,
}));
vi.mock('@/lib/store/new-uuid', () => import('@/testing/counted-ids'));

const { LastTime, Line, Rows, Complete } = WORKOUT_TEST_ID;
const { Exercises, UserSettings, WorkoutExercises, WorkoutSets, Workouts } = TABLE_NAME;
const OWN = makeExercise({ weightUnit: WEIGHT_UNIT.Kg });
const SECOND = testUuid(710);
const CARD = makeWorkoutExercise({ weightUnit: WEIGHT_UNIT.Kg });

let app: AppHarness;
let disk: ReturnType<typeof failingDb>;
/** Every query of the history, in order. */
let asked: string[];
let m: Mounted | null;
const { find, tap, enter } = gesturesOn(() => document.body);
const line = () => find(LastTime)?.textContent ?? null;

const later = () => {
  act(() => {
    vi.advanceTimersByTime(DOUBLE_TAP_MS);
  });
};
const tapSlowly = (id: string) => {
  tap(id);
  later();
};
const show = (screen = <WorkoutScreen />) => {
  m?.unmount();
  m = mountWithToasts(screen);
};
const spread = () => {
  tapSlowly(PART_TEST_ID.toggle(Line));
};
const past = (localDay: string, sets: PastCard['sets'], settings: PastCard['settings'] = {}) => ({
  workout: { localDay },
  cards: [
    { key: OWN.id, isOwn: true, sets, settings: { weightUnit: WEIGHT_UNIT.Kg, ...settings } },
  ],
});

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  reportError.mockReset();
  restartIds();
  forgetWorkoutUi();
  const db = openSettingsDb();
  asked = [];
  disk = failingDb({
    ...db,
    all: (sql, values) => {
      if (/JOIN|EXISTS/.test(sql)) asked.push(sql);
      return db.all(sql, values);
    },
  });
  app = startAppHarness(makeCatalog(1, SQUAT), disk);
  m = null;
  app.seed({
    [UserSettings]: [makeSettings()],
    [Workouts]: [makeWorkout()],
    [Exercises]: [OWN],
    [WorkoutExercises]: [CARD],
    [WorkoutSets]: [0, 1, 2].map((position) =>
      makeWorkoutSet({ id: testUuid(701 + position), position, weight: 60, reps: 8 }),
    ),
  });
});
afterEach(() => {
  m?.unmount();
  app.stop();
  vi.useRealTimers();
});

describe('what the line says', () => {
  it('is the last finished workout, over the spread sets only', () => {
    const times = [
      past('2026-01-03', [
        { weight: 100, reps: 5 },
        { weight: 90, reps: 8 },
      ]),
      past('2026-01-01', [{ weight: 140, reps: 5 }]),
    ];
    app.seed(makeHistory(times));
    show();
    expect(line()).toBeNull();
    spread();
    expect(line()).toBe('Прошлый раз, 3 янв: 100×5 · 90×8');
  });

  it('is in the units of the card, of another year with its year, and «—» for a set not done', () => {
    app.seed(
      makeHistory([
        past(
          '2025-11-05',
          [
            { weight: 1, reps: 1, doneAt: null },
            { weight: 225, reps: 5 },
            null,
            { weight: 220, reps: 4 },
          ],
          {
            weightUnit: WEIGHT_UNIT.Lb,
          },
        ),
      ]),
    );
    show();
    spread();
    // By the step of 2.5 kg.
    expect(line()).toBe('Прошлый раз, 5 ноя 2025: — · 102,5×5 · — · 100×4');
    act(() => {
      app.seed({ [UserSettings]: [makeSettings({ locale: LOCALE.En })] });
    });
    expect(line()).toBe('Last time, Nov 5, 2025: — · 102.5×5 · — · 100×4');
  });

  it('is not drawn again by a number that changes under it', () => {
    app.seed(makeHistory([past('2026-01-03', [{ weight: 100, reps: 5 }])]));
    show();
    spread();
    m?.reset();
    tapSlowly(PART_TEST_ID.more(`${WORKOUT_TEST_ID.Set}-weight`));
    expect(m?.renders.get('WorkoutCard')).toBe(1);
    expect(m?.renders.get('LastTime')).toBeUndefined();
  });

  it('is not there without a finished workout, or with one of another type only', () => {
    app.seed(
      makeHistory([
        past('2026-01-03', [{ weight: 10, reps: 5 }], { type: EXERCISE_TYPE.Bodyweight }),
      ]),
    );
    show();
    spread();
    expect(find(Rows)).not.toBeNull();
    expect(line()).toBeNull();
  });
});

describe('the history', () => {
  const gestures = () => {
    spread();
    tapSlowly(Complete);
    enter(`${WORKOUT_TEST_ID.Set}-weight-field`, '65');
    spread();
    tapSlowly(PART_TEST_ID.add(Rows));
  };

  it('is read once for each exercise after a start of the app, as its card first opens', () => {
    const ofSquat = { workout: {}, cards: [{ key: SQUAT.slug, sets: [{ weight: 120, reps: 3 }] }] };
    app.seed(makeHistory([past('2026-01-03', [{ weight: 100, reps: 5 }]), ofSquat]));
    app.seed({
      [WorkoutExercises]: [
        makeWorkoutExercise({
          id: SECOND,
          position: 1,
          ...namedExerciseOf(SQUAT.slug, false),
          weightUnit: WEIGHT_UNIT.Kg,
        }),
      ],
      [WorkoutSets]: [
        makeWorkoutSet({ id: testUuid(711), workoutExerciseId: SECOND, weight: 60, reps: 8 }),
      ],
    });
    asked.length = 0;
    const openBoth = () => {
      show();
      expect(asked).toHaveLength(1);
      gestures();
      expect(line()).toBe('Прошлый раз, 3 янв: 100×5');
      expect(asked).toHaveLength(1);
      tapSlowly(WORKOUT_TEST_ID.card(1));
      expect(asked).toHaveLength(2);
      tapSlowly(WORKOUT_TEST_ID.card(0));
      tapSlowly(WORKOUT_TEST_ID.card(1));
      tapSlowly(PART_TEST_ID.more(`${WORKOUT_TEST_ID.Set}-weight`));
      expect(asked).toHaveLength(2);
    };
    openBoth();
    // The app was killed: nothing of it is left but the database.
    m?.unmount();
    m = null;
    forgetWorkoutUi();
    registerHistory(createSqliteReadModel(disk));
    asked.length = 0;
    openBoth();
  });

  it('is read again after «Завершить», and after a change of the history', () => {
    app.seed(makeHistory([past('2026-01-03', [{ weight: 100, reps: 5 }])]));
    show();
    spread();
    expect(line()).toBe('Прошлый раз, 3 янв: 100×5');
    tapSlowly(Complete);
    tapSlowly(WORKOUT_TEST_ID.Finish);
    tapSlowly(PART_TEST_ID.action(WORKOUT_TEST_ID.FinishSheet));
    show(<TodayScreen />);
    tapSlowly(WORKOUT_TEST_ID.Start);
    show();
    tapSlowly(WORKOUT_TEST_ID.Add);
    tapSlowly(WORKOUT_TEST_ID.FoldAll);
    tapSlowly(WORKOUT_TEST_ID.offered(OWN.id));
    // It starts from the best time, one set, and the last one is what was just finished.
    tapSlowly(Complete);
    expect(line()).toBe('Прошлый раз, 5 янв: 60×8');
    // Rows that come from no command: a restore from a file.
    act(() => {
      app.seed(makeHistory([past('2026-01-06', [{ weight: 70, reps: 5 }])], 5));
    });
    m?.unmount();
    show();
    expect(line()).toBe('Прошлый раз, 6 янв: 70×5');
  });

  it('that cannot be read is said once, and the workout goes on without the line', () => {
    app.seed(makeHistory([past('2026-01-03', [{ weight: 100, reps: 5 }])]));
    disk.failOnce('JOIN');
    show();
    spread();
    expect(line()).toBeNull();
    tapSlowly(Complete);
    spread();
    expect(find(Rows)).not.toBeNull();
    expect(line()).toBeNull();
    expect(reportError).toHaveBeenCalledExactlyOnceWith(
      'history_read',
      expect.any(String),
      expect.any(Error),
    );
  });
});
