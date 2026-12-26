import { COMMAND_KIND } from '@tally/shared/commands';
import { LOCALE, type Locale, TABLE_NAME, WORKOUT_TEST_ID } from '@tally/shared/model';
import {
  DEADLIFT,
  makeCatalog,
  makeSettings,
  makeWorkout,
  SQUAT,
  TEST_DAY,
  TEST_NOW,
  testUuid,
} from '@tally/shared/testing';
import { router } from 'expo-router';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PART_TEST_ID, TOAST_TEST_ID } from '@/components/ui';
import { DOUBLE_TAP_MS } from '@/components/ui/use-one-at-a-time';
import { failingDb } from '@/lib/db/testing/failing-db';
import { openSettingsDb } from '@/lib/store/testing/harness';
import { type AppHarness, startAppHarness } from '@/testing/app-harness';
import { mountWithToasts } from '@/testing/mount-with-toasts';
import type { Mounted } from '@/testing/render-harness';
import { gesturesOn, labelOf } from '@/testing/screen-gestures';
import { seedCard, setId } from '@/testing/workout-cards';

import { forgetWorkoutUi, readWorkoutUi } from '../hooks/workout-ui-store';
import { WorkoutScreen } from './workout-screen';

// «Завершить тренировку» and «Отменить тренировку» (requirements 5.2, 5.5), over the real dispatcher and
// SQLite.

vi.mock('@/lib/store/new-uuid', () => import('@/testing/counted-ids'));

const { Finish, FinishSheet, Cancel, Complete, card } = WORKOUT_TEST_ID;
const YES = PART_TEST_ID.action(FinishSheet);
const UNDO = PART_TEST_ID.action(TOAST_TEST_ID);
const { Workouts, WorkoutExercises, WorkoutSets } = TABLE_NAME;
const AT_START = { openedId: null, setIds: {}, spread: {}, stepOpen: {} };
const EIGHT = [80, 8] as const;

let db: ReturnType<typeof failingDb>;
let app: AppHarness;
let m: Mounted;
const { find, byTestId, tap, tapTwice, typeIn } = gesturesOn(() => document.body);
const open = () => {
  m = mountWithToasts(<WorkoutScreen />);
};
const later = () => {
  act(() => {
    vi.advanceTimersByTime(DOUBLE_TAP_MS);
  });
};
const said = () => find(TOAST_TEST_ID)?.textContent ?? '';
const stored = () => [Workouts, WorkoutExercises, WorkoutSets].map((table) => app.rows(table));
const speak = (locale: Locale) => {
  app.seed({ [TABLE_NAME.UserSettings]: [makeSettings({ locale })] });
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  forgetWorkoutUi();
  db = failingDb(openSettingsDb());
  app = startAppHarness(makeCatalog(1, SQUAT, DEADLIFT), db);
  app.seed({ [Workouts]: [makeWorkout()] });
});
afterEach(() => {
  m.unmount();
  app.stop();
  vi.mocked(router.dismissTo).mockReset();
  vi.mocked(router.push).mockReset();
  vi.useRealTimers();
});

describe('«Завершить тренировку»', () => {
  it('takes the place of «Отменить тренировку» with the first set done', () => {
    seedCard(app, 0, SQUAT.slug, [EIGHT, EIGHT]);
    open();
    expect(labelOf(byTestId(Cancel))).toBe('Отменить тренировку');
    expect(find(Finish)).toBeNull();
    tap(Complete);
    expect(labelOf(byTestId(Finish))).toBe('Завершить тренировку');
    expect(find(Cancel)).toBeNull();
  });

  it.each([
    [
      LOCALE.Ru,
      ['Завершить тренировку?', 'Сделано 1 из 5 подходов', '4 не сделаны', 'уйдёт в историю'],
      'Тренировка сохранена',
    ],
    [
      LOCALE.En,
      ['Finish the workout?', '1 of 5 sets done', '4 not done', 'goes to your history'],
      'Workout saved',
    ],
    [
      LOCALE.Pl,
      ['Zakończyć trening?', 'Zrobiono 1 z 5 serii', '4 niezrobione', 'trafi do historii'],
      'Trening zapisany',
    ],
  ])(
    'says what will happen, sends it to the history and shows «Сегодня» (%s)',
    (locale, lines, done) => {
      seedCard(app, 0, SQUAT.slug, [EIGHT, EIGHT]);
      seedCard(app, 1, DEADLIFT.slug, [EIGHT, EIGHT, EIGHT], [0]);
      speak(locale);
      open();
      tap(card(0));
      later();
      expect(readWorkoutUi()).not.toEqual(AT_START);
      tap(Finish);
      for (const line of lines) expect(byTestId(FinishSheet).textContent).toContain(line);
      expect(app.rows(Workouts)).toMatchObject([{ state: 'running' }]);
      later();
      tapTwice(YES);
      expect(app.applied()).toBe(1);
      expect(app.rows(Workouts)).toMatchObject([{ state: 'finished', localDay: TEST_DAY }]);
      expect(app.rows(WorkoutExercises)).toMatchObject([
        { exerciseSlug: DEADLIFT.slug, position: 0 },
      ]);
      expect(app.rows(WorkoutSets)).toHaveLength(3);
      expect(router.dismissTo).toHaveBeenCalledExactlyOnceWith('/(tabs)/today');
      expect(said()).toBe(done);
      // Only «Отменить» of a cancelled one: a finished workout has none (requirements 5.5).
      expect(find(UNDO)).toBeNull();
      expect(readWorkoutUi()).toEqual(AT_START);
    },
  );

  it('is not answered by a second fast tap: «Завершить» comes under the finger', () => {
    seedCard(app, 0, SQUAT.slug, [EIGHT, EIGHT], [0]);
    open();
    tap(Finish);
    tap(YES);
    expect(find(FinishSheet)).not.toBeNull();
    expect(app.rows(Workouts)).toMatchObject([{ state: 'running' }]);
    later();
    tap(YES);
    expect(find(FinishSheet)).toBeNull();
    expect(app.rows(Workouts)).toMatchObject([{ state: 'finished' }]);
  });

  it('has no line of what is not done when all is', () => {
    seedCard(app, 0, SQUAT.slug, [EIGHT], [0]);
    open();
    tap(Finish);
    expect(byTestId(FinishSheet).textContent).toContain('Сделано 1 из 1 подхода');
    expect(byTestId(FinishSheet).textContent).not.toContain('не сделан');
  });

  it('«Отмена» leaves the workout, and the next sheet counts again', () => {
    seedCard(app, 0, SQUAT.slug, [EIGHT, EIGHT], [0]);
    open();
    tap(Finish);
    later();
    tap(PART_TEST_ID.cancel(FinishSheet));
    expect(find(FinishSheet)).toBeNull();
    expect(app.applied()).toBe(0);
    later();
    tap(Complete);
    later();
    tap(Finish);
    expect(byTestId(FinishSheet).textContent).toContain('Сделано 2 из 2 подходов');
  });

  it('takes the number being typed first, and does not open over one that is wrong', () => {
    seedCard(app, 0, SQUAT.slug, [EIGHT, EIGHT], [0]);
    open();
    const field = `${WORKOUT_TEST_ID.Set}-weight-field`;
    typeIn(field, 'x');
    tap(Finish);
    expect(find(FinishSheet)).toBeNull();
    expect(said()).toBe('Введите число, например 102,5');
    later();
    typeIn(field, '82,5');
    tap(Finish);
    later();
    tap(YES);
    expect(app.rows(WorkoutSets).map(({ weight }) => weight)).toEqual([80, 82.5]);
  });

  it('that could not be written leaves the workout and its screen, and works at the next tap', () => {
    seedCard(app, 0, SQUAT.slug, [EIGHT]);
    seedCard(app, 1, DEADLIFT.slug, [EIGHT], [0]);
    open();
    const before = stored();
    db.failOnce(`INTO ${Workouts}`);
    tap(Finish);
    later();
    tap(YES);
    expect(stored()).toEqual(before);
    expect(router.dismissTo).not.toHaveBeenCalled();
    expect(said()).toBe('Не получилось, ничего не изменено');
    later();
    tap(Finish);
    later();
    tap(YES);
    expect(app.rows(Workouts)).toMatchObject([{ state: 'finished' }]);
  });
});

describe('«Отменить тренировку»', () => {
  it.each([
    [LOCALE.Ru, 'Тренировка отменена', 'Отменить'],
    [LOCALE.En, 'Workout cancelled', 'Undo'],
    [LOCALE.Pl, 'Trening anulowany', 'Cofnij'],
  ])('ends it at once, and its «Отменить» opens the same one again (%s)', (locale, text, undo) => {
    seedCard(app, 0, SQUAT.slug, [EIGHT, EIGHT]);
    seedCard(app, 1, DEADLIFT.slug, [EIGHT]);
    speak(locale);
    const before = stored();
    open();
    tap(card(1));
    later();
    tapTwice(Cancel);
    expect(stored()).toEqual([[], [], []]);
    expect(app.applied()).toBe(1);
    expect(router.dismissTo).toHaveBeenCalledExactlyOnceWith('/(tabs)/today');
    expect(readWorkoutUi()).toEqual(AT_START);
    expect(said()).toBe(`${text}${undo}`);
    tap(UNDO);
    expect(stored()).toEqual(before);
    expect(router.push).toHaveBeenCalledExactlyOnceWith('/workout');
  });

  it('ends an empty one too', () => {
    open();
    tap(Cancel);
    expect(app.rows(Workouts)).toEqual([]);
  });

  it('is not undone over another workout, which stays as it is, and says so', () => {
    seedCard(app, 0, SQUAT.slug, [EIGHT]);
    open();
    tap(Cancel);
    act(() => {
      app.dispatch({
        kind: COMMAND_KIND.StartWorkout,
        payload: { id: testUuid(299), startedAt: TEST_NOW, localDay: TEST_DAY },
      });
    });
    const before = stored();
    tap(UNDO);
    expect(stored()).toEqual(before);
    expect(app.rows(Workouts)).toMatchObject([{ id: testUuid(299) }]);
    expect(said()).toBe('Отменить не получилось');
    expect(router.push).not.toHaveBeenCalled();
  });

  it('takes the number being typed first: «Отменить» brings it back too', () => {
    const [id] = [setId(0, 0), seedCard(app, 0, SQUAT.slug, [EIGHT])];
    open();
    typeIn(`${WORKOUT_TEST_ID.Set}-weight-field`, '90');
    tap(Cancel);
    tap(UNDO);
    expect(app.rows(WorkoutSets)).toMatchObject([{ id, weight: 90 }]);
  });
});

it('without a running workout its screen leaves to «Сегодня»', () => {
  app.stop();
  open();
  expect(router.dismissTo).toHaveBeenCalledExactlyOnceWith('/(tabs)/today');
});
