import { TABLE_NAME, WORKOUT_TEST_ID } from '@tally/shared/model';
import { makeCatalog, makeSettings, makeWorkout, SQUAT } from '@tally/shared/testing';
import { act } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { DOUBLE_TAP_MS } from '@/components/ui/use-one-at-a-time';
import { type AppHarness, startAppHarness } from '@/testing/app-harness';
import { mountWithToasts } from '@/testing/mount-with-toasts';
import type { Mounted } from '@/testing/render-harness';
import { leaveAndReturn } from '@/testing/screen-focus';
import { gesturesOn } from '@/testing/screen-gestures';
import { seedCard, setId } from '@/testing/workout-cards';

import { forgetWorkoutUi } from '../hooks/workout-ui-store';
import { WorkoutScreen } from './workout-screen';

vi.mock('expo-router', async () => {
  const { useFocusEffect } = await import('@/testing/screen-focus');
  return { useFocusEffect, router: {}, Redirect: () => null };
});

vi.mock('@/lib/store/new-uuid', () => import('@/testing/counted-ids'));

const { Complete } = WORKOUT_TEST_ID;
let app: AppHarness;
let m: Mounted;
const { tap } = gesturesOn(() => document.body);
const doneSets = () =>
  app
    .rows(TABLE_NAME.WorkoutSets)
    .filter(({ doneAt }) => doneAt !== null)
    .map(({ id }) => id);
const later = () => {
  act(() => {
    vi.advanceTimersByTime(DOUBLE_TAP_MS);
  });
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  forgetWorkoutUi();
  app = startAppHarness(makeCatalog(1, SQUAT));
  app.seed({
    [TABLE_NAME.UserSettings]: [makeSettings()],
    [TABLE_NAME.Workouts]: [makeWorkout()],
  });
  seedCard(app, 0, SQUAT.slug, [
    [80, 8],
    [80, 8],
  ]);
  m = mountWithToasts(<WorkoutScreen />);
});
afterEach(() => {
  m.unmount();
  app.stop();
  vi.useRealTimers();
});

it('«Готово» takes no tap right after a form over the workout went away, and takes a later one', () => {
  leaveAndReturn();
  tap(Complete);
  expect(doneSets()).toEqual([]);
  later();
  tap(Complete);
  expect(doneSets()).toEqual([setId(0, 0)]);
});

it('«Готово» takes the first tap on a workout that was just opened', () => {
  tap(Complete);
  expect(doneSets()).toEqual([setId(0, 0)]);
});
