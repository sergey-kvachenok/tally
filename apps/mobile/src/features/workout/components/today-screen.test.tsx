import { TABLE_NAME, WORKOUT_TEST_ID } from '@tally/shared/model';
import { makeSettings, makeWorkout, testUuid } from '@tally/shared/testing';
import { router } from 'expo-router';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { type AppHarness, startAppHarness } from '@/testing/app-harness';
import { restartIds } from '@/testing/counted-ids';
import { mountWithToasts } from '@/testing/mount-with-toasts';
import type { Mounted } from '@/testing/render-harness';
import { gesturesOn } from '@/testing/screen-gestures';

import { TodayScreen } from './today-screen';

// «Сегодня» without a program (requirements 5.1), over the real dispatcher and SQLite.

vi.mock('@/lib/store/new-uuid', () => import('@/testing/counted-ids'));

let app: AppHarness;
let m: Mounted;
const { find, byTestId, tapTwice } = gesturesOn(() => document.body);

beforeEach(() => {
  restartIds();
  app = startAppHarness();
  app.seed({ [TABLE_NAME.UserSettings]: [makeSettings()] });
});
afterEach(() => {
  m.unmount();
  app.stop();
  vi.mocked(router.push).mockReset();
});

it('«Пустая тренировка» tapped twice begins one workout and opens it once', () => {
  m = mountWithToasts(<TodayScreen />);
  expect(find(WORKOUT_TEST_ID.Running)).toBeNull();
  tapTwice(WORKOUT_TEST_ID.Start);
  expect(app.rows(TABLE_NAME.Workouts)).toMatchObject([{ finishedAt: null }]);
  expect(vi.mocked(router.push).mock.calls).toEqual([['/workout']]);
  expect(find(WORKOUT_TEST_ID.Start)).toBeNull();
  expect(byTestId(WORKOUT_TEST_ID.Running).textContent).toContain('Идёт тренировка');
});

it('a workout that runs has its card, which leads back to it', () => {
  app.seed({ [TABLE_NAME.Workouts]: [makeWorkout()] });
  m = mountWithToasts(<TodayScreen />);
  const card = byTestId(WORKOUT_TEST_ID.Running);
  expect(card.getAttribute('aria-label')).toBe('Идёт тренировка. Тренировка. Продолжить');
  tapTwice(WORKOUT_TEST_ID.Running);
  expect(vi.mocked(router.push).mock.calls).toEqual([['/workout']]);
});

it('a finished workout is not on it', () => {
  app.seed({
    [TABLE_NAME.Workouts]: [
      makeWorkout({ id: testUuid(9), finishedAt: '2026-12-24T10:00:00.000Z' }),
    ],
  });
  m = mountWithToasts(<TodayScreen />);
  expect(find(WORKOUT_TEST_ID.Running)).toBeNull();
  expect(find(WORKOUT_TEST_ID.Start)).not.toBeNull();
});
