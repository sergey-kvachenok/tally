import {
  EXERCISE_SETS_MAX,
  EXERCISE_TYPE,
  TABLE_NAME,
  WORKOUT_TEST_ID,
  type WorkoutExercise,
} from '@tally/shared/model';
import {
  DEADLIFT,
  makeCatalog,
  makeSettings,
  makeWorkout,
  SQUAT,
  TEST_NOW,
} from '@tally/shared/testing';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PART_TEST_ID, TOAST_TEST_ID } from '@/components/ui';
import { DOUBLE_TAP_MS } from '@/components/ui/use-one-at-a-time';
import { failingDb } from '@/lib/db/testing/failing-db';
import { openSettingsDb } from '@/lib/store/testing/harness';
import { type AppHarness, startAppHarness } from '@/testing/app-harness';
import { restartIds } from '@/testing/counted-ids';
import { mountWithToasts } from '@/testing/mount-with-toasts';
import type { Mounted } from '@/testing/render-harness';
import { gesturesOn, labelOf } from '@/testing/screen-gestures';
import { seedCard, type SetRow } from '@/testing/workout-cards';

import { forgetWorkoutUi } from '../hooks/workout-ui-store';
import { WorkoutScreen } from './workout-screen';

// The sets of the running workout are corrected, added and deleted, and the weight step is changed
// (requirements 5.2), over the real dispatcher and SQLite.

vi.mock('@/lib/store/new-uuid', () => import('@/testing/counted-ids'));

const { card, Set: SET, Complete, Begun, Line, Rows, WeightStep } = WORKOUT_TEST_ID;
const LINE = PART_TEST_ID.toggle(Line);
const FOLD = PART_TEST_ID.toggle(Rows);
const ADD = PART_TEST_ID.add(Rows);
const DELETE = PART_TEST_ID.delete(SET);
const UNDO = PART_TEST_ID.action(TOAST_TEST_ID);
const STEP = PART_TEST_ID.toggle(WeightStep);
const WEIGHT = `${SET}-weight`;
const REPS = `${SET}-reps`;
const row = (index: number) => PART_TEST_ID.row(Rows, index);
/** Sets of 80 with 1, 2, 3 … repetitions, so that each is known by its numbers. */
const counted = (count: number): readonly SetRow[] =>
  Array.from({ length: count }, (_, at) => [80, at + 1] as const);

let app: AppHarness;
let db: ReturnType<typeof failingDb>;
let m: Mounted;
const { find, byTestId, tap, tapTwice, touch, typeIn, enter } = gesturesOn(() => document.body);
const open = () => {
  m = mountWithToasts(<WorkoutScreen />);
};
/** Longer than two taps that are one. */
const later = () => {
  act(() => {
    vi.advanceTimersByTime(DOUBLE_TAP_MS);
  });
};
const tapSlowly = (id: string) => {
  tap(id);
  later();
};
const isSpread = () => find(Rows) !== null;
/** The open set by the number it shows, and how the card is. */
const page = () => [
  /Подход (\d+)/.exec(find(SET)?.textContent ?? '')?.[1] ?? null,
  isSpread() ? 'spread' : 'stacked',
];
const button = () => byTestId(Complete).textContent;
const isInactive = (id: string) => byTestId(id).getAttribute('aria-disabled') === 'true';
const message = () => find(TOAST_TEST_ID)?.textContent;
const storedSets = () =>
  [...app.rows(TABLE_NAME.WorkoutSets)]
    .sort((a, b) => a.position - b.position)
    .map(({ weight, reps, doneAt }) => [weight, reps, doneAt]);
/** The exercises of the workout record something else than a weight and repetitions. */
const changeCard = (change: Partial<WorkoutExercise>) => {
  const cards = app.rows(TABLE_NAME.WorkoutExercises).map((one) => ({ ...one, ...change }));
  app.seed({ [TABLE_NAME.WorkoutExercises]: cards });
};
const reps = () => storedSets().map(([, count]) => count);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  restartIds();
  forgetWorkoutUi();
  db = failingDb(openSettingsDb());
  app = startAppHarness(makeCatalog(1, SQUAT, DEADLIFT), db);
  app.seed({
    [TABLE_NAME.UserSettings]: [makeSettings()],
    [TABLE_NAME.Workouts]: [makeWorkout()],
  });
});
afterEach(() => {
  m.unmount();
  app.stop();
  vi.useRealTimers();
});

describe('a done set', () => {
  const openDone = (place = 0) => {
    tapSlowly(LINE);
    tapSlowly(row(place));
  };

  it('is corrected and stays open; it is done since the same time, and the turn stays', () => {
    seedCard(app, 0, SQUAT.slug, counted(3), [0]);
    open();
    openDone();
    expect([page(), button()]).toEqual([['1', 'stacked'], 'Сохранить']);
    tap(PART_TEST_ID.more(REPS));
    typeIn(`${WEIGHT}-field`, '75');
    tapSlowly(Complete);
    expect(message()).toBe('Подход 1 сохранён');
    expect(find(UNDO)).toBeNull();
    expect([page(), button()]).toEqual([['1', 'stacked'], 'Сохранить']);
    expect(storedSets()).toEqual([
      [75, 2, TEST_NOW],
      [80, 2, null],
      [80, 3, null],
    ]);
    tapSlowly(LINE);
    tapSlowly(FOLD);
    expect([page(), button()]).toEqual([['2', 'stacked'], 'Готово']);
  });

  it('is never left without a number: «Сохранить» waits, and an emptied field returns to it', () => {
    seedCard(app, 0, SQUAT.slug, counted(2), [0]);
    open();
    openDone();
    typeIn(`${REPS}-field`, '');
    expect(isInactive(Complete)).toBe(true);
    enter(`${REPS}-field`, '');
    expect(message()).toBe('Введите целое число');
    expect(isInactive(Complete)).toBe(false);
    enter(`${WEIGHT}-field`, '');
    expect(storedSets()[0]).toEqual([80, 1, TEST_NOW]);
  });

  it('may lose its added weight, which is then 0', () => {
    seedCard(app, 0, SQUAT.slug, counted(2), [0]);
    changeCard({ type: EXERCISE_TYPE.Bodyweight });
    open();
    openDone();
    typeIn(`${WEIGHT}-field`, '');
    expect(isInactive(Complete)).toBe(false);
    tapSlowly(Complete);
    expect(message()).toBe('Подход 1 сохранён');
    expect(storedSets()[0]).toEqual([0, 1, TEST_NOW]);
  });

  it('is opened among others that are all done, and «Свернуть» leaves it on top', () => {
    seedCard(app, 0, SQUAT.slug, counted(3), [0, 1, 2]);
    open();
    expect(page()).toEqual([null, 'spread']);
    tapSlowly(row(1));
    expect(page()).toEqual(['2', 'stacked']);
    tapSlowly(LINE);
    tapSlowly(FOLD);
    expect(page()).toEqual(['2', 'stacked']);
  });

  it('reminds of no other exercise, unlike one to be done', () => {
    seedCard(app, 0, SQUAT.slug, counted(2), [0]);
    seedCard(app, 1, DEADLIFT.slug, counted(2), [0]);
    open();
    tapSlowly(card(0));
    expect(find(Begun)).not.toBeNull();
    openDone();
    expect(find(Begun)).toBeNull();
  });

  it('just done is left: the exercise opens later as all of it is done', () => {
    seedCard(app, 0, SQUAT.slug, counted(1));
    seedCard(app, 1, DEADLIFT.slug, counted(1));
    open();
    tapSlowly(Complete);
    tapSlowly(card(0));
    expect(page()).toEqual([null, 'spread']);
  });
});

describe('«+ Подход»', () => {
  it('puts the numbers of the last set at the end, and the set whose turn it is stays open', () => {
    seedCard(app, 0, SQUAT.slug, counted(3), [0]);
    open();
    expect(find(ADD)).toBeNull();
    tapSlowly(LINE);
    tapTwice(ADD);
    later();
    expect(page()).toEqual(['2', 'spread']);
    expect(storedSets().at(-1)).toEqual([80, 3, null]);
    expect(reps()).toEqual([1, 2, 3, 3]);
  });

  it('keeps a set that was passed by open, though the last one was done last', () => {
    seedCard(app, 0, SQUAT.slug, counted(3), [0, 2]);
    open();
    tapSlowly(LINE);
    tapSlowly(ADD);
    expect(page()).toEqual(['2', 'spread']);
  });

  it('leaves a done set that is open for the one whose turn it is', () => {
    seedCard(app, 0, SQUAT.slug, counted(3), [0]);
    open();
    tapSlowly(LINE);
    tapSlowly(row(0));
    tapSlowly(LINE);
    tapSlowly(ADD);
    expect(page()).toEqual(['2', 'spread']);
  });

  it('opens the new set when all are done, and the sets stay spread', () => {
    seedCard(app, 0, SQUAT.slug, counted(2), [0, 1]);
    open();
    tapSlowly(ADD);
    expect([page(), button()]).toEqual([['3', 'spread'], 'Готово']);
    tapSlowly(Complete);
    expect(page()).toEqual([null, 'spread']);
  });

  it('is inactive at the most sets', () => {
    seedCard(app, 0, SQUAT.slug, counted(EXERCISE_SETS_MAX));
    open();
    tapSlowly(LINE);
    expect(isInactive(ADD)).toBe(true);
    expect(labelOf(byTestId(ADD))).toContain('Не больше 50 подходов');
    tapSlowly(ADD);
    expect(reps()).toHaveLength(50);
  });
});

describe('«Удалить»', () => {
  it('takes the open set away at once, and «Отменить» brings the same one back', () => {
    seedCard(app, 0, SQUAT.slug, counted(4), [0, 1]);
    open();
    tapSlowly(LINE);
    tapSlowly(row(1));
    const before = app.rows(TABLE_NAME.WorkoutSets);
    expect(labelOf(byTestId(DELETE))).toBe('Удалить: Подход 2');
    tapTwice(DELETE);
    later();
    expect(message()).toContain('Подход удалён');
    expect(reps()).toEqual([1, 3, 4]);
    expect([page(), button()]).toEqual([['2', 'stacked'], 'Готово']);
    tapSlowly(UNDO);
    expect(app.rows(TABLE_NAME.WorkoutSets)).toEqual(expect.arrayContaining([...before]));
    expect(reps()).toEqual([1, 2, 3, 4]);
    expect([page(), button()]).toEqual([['2', 'stacked'], 'Сохранить']);
  });

  it('of the last one opens the one before it, among the spread sets too', () => {
    seedCard(app, 0, SQUAT.slug, counted(3));
    open();
    tapSlowly(LINE);
    tapSlowly(row(2));
    tapSlowly(LINE);
    tapSlowly(DELETE);
    expect(page()).toEqual(['2', 'spread']);
  });

  it('is not there for the only set', () => {
    seedCard(app, 0, SQUAT.slug, counted(2));
    open();
    tapSlowly(DELETE);
    expect(reps()).toEqual([2]);
    expect(find(DELETE)).toBeNull();
  });

  it('of the last one to do leaves the exercise done and spread; «Отменить» opens it again', () => {
    seedCard(app, 0, SQUAT.slug, counted(3), [0, 1]);
    open();
    tapSlowly(DELETE);
    expect(page()).toEqual([null, 'spread']);
    tapSlowly(UNDO);
    expect([page(), button()]).toEqual([['3', 'stacked'], 'Готово']);
  });

  it('of a done one among others that are all done opens the next', () => {
    seedCard(app, 0, SQUAT.slug, counted(3), [0, 1, 2]);
    open();
    tapSlowly(row(0));
    tapSlowly(DELETE);
    expect([page(), reps()]).toEqual([
      ['1', 'stacked'],
      [2, 3],
    ]);
  });

  describe('with another exercise', () => {
    const isOpen = (place: number) => byTestId(card(place)).contains(find(SET) ?? find(Rows));

    it('keeps its exercise open when the turn goes to the other, and so does «Отменить»', () => {
      seedCard(app, 0, SQUAT.slug, counted(3), [0, 1]);
      seedCard(app, 1, DEADLIFT.slug, counted(2));
      open();
      tapSlowly(DELETE);
      expect([isOpen(0), page()]).toEqual([true, [null, 'spread']]);
      tapSlowly(UNDO);
      expect([isOpen(0), page()]).toEqual([true, ['3', 'stacked']]);
    });

    it('keeps it open without the only done set of the workout', () => {
      seedCard(app, 0, SQUAT.slug, counted(2));
      seedCard(app, 1, DEADLIFT.slug, counted(2), [0]);
      open();
      tapSlowly(LINE);
      tapSlowly(row(0));
      tapSlowly(DELETE);
      expect([isOpen(1), page()]).toEqual([true, ['1', 'stacked']]);
    });

    it('is undone later without leaving the exercise that is open by then', () => {
      seedCard(app, 0, SQUAT.slug, counted(3), [0, 1]);
      seedCard(app, 1, DEADLIFT.slug, counted(2));
      open();
      tapSlowly(DELETE);
      tapSlowly(card(1));
      tapSlowly(UNDO);
      expect([isOpen(1), page()]).toEqual([true, ['1', 'stacked']]);
      tapSlowly(card(0));
      expect([isOpen(0), page()]).toEqual([true, ['3', 'stacked']]);
    });
  });

  it.each([
    ['95', 95, undefined],
    ['x', 80, 'Введите число, например 102,5'],
  ])('is undone after «%s» typed in another set is taken or refused', (text, weight, said) => {
    seedCard(app, 0, SQUAT.slug, counted(3));
    open();
    tapSlowly(DELETE);
    typeIn(`${WEIGHT}-field`, text);
    tapSlowly(UNDO);
    expect(storedSets()).toEqual([
      [80, 1, null],
      [weight, 2, null],
      [80, 3, null],
    ]);
    expect(page()).toEqual(['1', 'stacked']);
    expect(message()).toBe(said);
  });

  it('that could not be undone is to be tapped again, though a text was refused with it', () => {
    seedCard(app, 0, SQUAT.slug, counted(3));
    open();
    tapSlowly(DELETE);
    typeIn(`${WEIGHT}-field`, 'x');
    db.failOnce(`INSERT INTO ${TABLE_NAME.WorkoutSets}`);
    tapSlowly(UNDO);
    expect(app.reported).toHaveLength(1);
    expect(reps()).toEqual([2, 3]);
    tapSlowly(UNDO);
    expect(reps()).toEqual([1, 2, 3]);
  });
});

describe('a held + of an exercise that a second finger leaves', () => {
  /** Of the exercise at the place 0; the button goes away under the finger. */
  const hold = () => {
    touch(PART_TEST_ID.more(WEIGHT), 'touchstart');
    act(() => {
      vi.advanceTimersByTime(1_000);
    });
  };
  const isOpen = (place: number) => byTestId(card(place)).contains(find(SET));

  it('keeps its number, and the exercise that was tapped stays open', () => {
    seedCard(app, 0, SQUAT.slug, counted(1));
    seedCard(app, 1, DEADLIFT.slug, counted(1));
    open();
    hold();
    tapSlowly(card(1));
    expect(isOpen(1)).toBe(true);
    expect(storedSets()[0]?.[0]).toBeGreaterThan(80);
  });

  it('keeps its number, and the exercise that «Готово» of the last set led to stays open', () => {
    seedCard(app, 0, SQUAT.slug, counted(1));
    seedCard(app, 1, DEADLIFT.slug, counted(1));
    open();
    hold();
    tapSlowly(Complete);
    expect(isOpen(1)).toBe(true);
    expect(storedSets()[0]?.[0]).toBeGreaterThan(80);
  });
});

describe('«Шаг веса»', () => {
  const CHIP = PART_TEST_ID.row(WeightStep, 5);
  const steps = () =>
    app
      .rows(TABLE_NAME.WorkoutExercises)
      .map(({ weightStep, ownWeightStep, usesOwnWeightStep }) => [
        weightStep,
        ownWeightStep,
        usesOwnWeightStep,
      ]);
  it('is of this card only, and − and + use it at once', () => {
    seedCard(app, 0, SQUAT.slug, counted(2));
    seedCard(app, 1, DEADLIFT.slug, counted(2));
    open();
    expect(labelOf(byTestId(STEP))).toBe('Шаг веса: 2,5 кг');
    tapSlowly(STEP);
    tapSlowly(`${WeightStep}-own`);
    enter(`${WeightStep}-own-field`, '7,5');
    expect(labelOf(byTestId(STEP))).toBe('Шаг веса: 7,5 кг');
    tapSlowly(PART_TEST_ID.more(WEIGHT));
    expect(storedSets()[0]?.[0]).toBe(87.5);
    expect(steps()).toEqual([
      [2.5, 7.5, true],
      [2.5, null, false],
    ]);
    expect(app.rows(TABLE_NAME.ExerciseEdits)).toEqual([]);
  });

  it('folds at a choice, and «Готово», which comes under the finger, is not for a second fast tap', () => {
    seedCard(app, 0, SQUAT.slug, counted(3));
    open();
    tapSlowly(STEP);
    expect(byTestId(STEP).getAttribute('aria-expanded')).toBe('true');
    tap(CHIP);
    expect(byTestId(STEP).getAttribute('aria-expanded')).toBe('false');
    tap(Complete);
    expect(storedSets().map(([, , doneAt]) => doneAt)).toEqual([null, null, null]);
    expect(steps()).toEqual([[5, null, false]]);
  });

  it('is there for an exercise with a weight only', () => {
    seedCard(app, 0, SQUAT.slug, [[null, null]]);
    changeCard({ type: EXERCISE_TYPE.Cardio, recordsDistance: true });
    open();
    expect(find(SET)).not.toBeNull();
    expect(find(STEP)).toBeNull();
  });

  it('that is still being typed is taken by «Готово»', () => {
    seedCard(app, 0, SQUAT.slug, counted(3));
    open();
    tapSlowly(STEP);
    tapSlowly(`${WeightStep}-own`);
    typeIn(`${WeightStep}-own-field`, '3');
    tapSlowly(Complete);
    expect(steps()).toEqual([[2.5, 3, true]]);
    expect(storedSets().map(([, , doneAt]) => doneAt !== null)).toEqual([true, false, false]);
  });
});
