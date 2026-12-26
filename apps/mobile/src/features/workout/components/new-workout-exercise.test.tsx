import {
  CARDIO_FIELD,
  EXERCISE_TEST_ID,
  EXERCISE_TYPE,
  LIBRARY_TEST_ID,
  type Locale,
  LOCALE,
  MUSCLE_GROUP,
  TABLE_NAME,
  WEIGHT_UNIT,
  WORKOUT_TEST_ID,
} from '@tally/shared/model';
import {
  makeArchivedExercise,
  makeCatalog,
  makeExercise,
  makeExerciseSet,
  makeSettings,
  makeWorkout,
  PLANK,
  SQUAT,
  TEST_ID,
  TEST_NOW,
  testUuid,
} from '@tally/shared/testing';
import { router } from 'expo-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PART_TEST_ID, TOAST_TEST_ID } from '@/components/ui';
import { failingDb } from '@/lib/db/testing/failing-db';
import { snapshotLocalDb } from '@/lib/db/testing/snapshot';
import { appStore } from '@/lib/store/app-store';
import { openSettingsDb } from '@/lib/store/testing/harness';
import { type AppHarness, startAppHarness } from '@/testing/app-harness';
import { restartIds } from '@/testing/counted-ids';
import { mountWithToasts } from '@/testing/mount-with-toasts';
import type { Mounted } from '@/testing/render-harness';
import { gesturesOn } from '@/testing/screen-gestures';
import { seedCard } from '@/testing/workout-cards';

import { forgetWorkoutUi } from '../hooks/workout-ui-store';
import { NewWorkoutExercise } from './new-workout-exercise';
import { WorkoutScreen } from './workout-screen';

// The form of a new exercise opened from the running workout (requirements 4.6, 5.5), over the real
// dispatcher and SQLite.

vi.mock('@/lib/store/new-uuid', () => import('@/testing/counted-ids'));

const { Save, Name, Fields, Sets } = EXERCISE_TEST_ID;
const { Lookalike } = LIBRARY_TEST_ID;
const { card, Set: SET } = WORKOUT_TEST_ID;
const OPEN = PART_TEST_ID.open(Sets);
const ARCHIVED = {
  ...SQUAT,
  slug: 'front-squat',
  names: { ...SQUAT.names, ru: 'Фронтальный присед' },
};
const CATALOG = makeCatalog(1, SQUAT, PLANK, ARCHIVED);
const HANG = makeExercise({
  id: testUuid(302),
  name: 'Вис на турнике',
  type: EXERCISE_TYPE.Time,
  muscleGroup: MUSCLE_GROUP.UpperBack,
});

let app: AppHarness;
let db: ReturnType<typeof failingDb>;
let m: Mounted;
const { find, byTestId, all, tap, tapTwice, typeIn, enter } = gesturesOn(() => document.body);
const openForm = (name: string) => {
  m = mountWithToasts(<NewWorkoutExercise workoutId={TEST_ID.Workout} name={name} />);
};
const message = () => find(TOAST_TEST_ID)?.textContent;
/** The own exercises, and the cards that came after the squat the workout begins with. */
const created = () => app.rows(TABLE_NAME.Exercises).filter(({ id }) => id !== HANG.id);
const added = () => app.rows(TABLE_NAME.WorkoutExercises).filter(({ position }) => position > 0);

beforeEach(() => {
  restartIds();
  forgetWorkoutUi();
  db = failingDb(openSettingsDb());
  app = startAppHarness(CATALOG, db);
  app.seed({
    [TABLE_NAME.UserSettings]: [makeSettings()],
    [TABLE_NAME.Workouts]: [makeWorkout()],
    [TABLE_NAME.Exercises]: [HANG],
    [TABLE_NAME.ExerciseSets]: [
      makeExerciseSet({ id: testUuid(303), exerciseId: HANG.id, timeSec: 60 }),
    ],
    [TABLE_NAME.ArchivedExercises]: [makeArchivedExercise({ exerciseSlug: ARCHIVED.slug })],
  });
  seedCard(app, 0, SQUAT.slug, [[80, 8]]);
});
afterEach(() => {
  m.unmount();
  app.stop();
  vi.mocked(router.dismissTo).mockReset();
  vi.mocked(router.replace).mockReset();
  vi.mocked(router.back).mockReset();
  vi.mocked(router.canGoBack).mockReset();
});

describe('«Создать»', () => {
  it('creates the exercise and puts it at the end of the workout, open, with the sets of the form', () => {
    openForm('Жим в Смите');
    enter(`${OPEN}-weight-field`, '60');
    enter(`${OPEN}-reps-field`, '8');
    tap(PART_TEST_ID.add(Sets));
    enter(`${OPEN}-reps-field`, '6');
    // Two fast taps are one exercise and one card.
    tapTwice(Save);
    tap(Save);

    expect(created()).toMatchObject([{ name: 'Жим в Смите', type: 'weight_reps' }]);
    const [exercise] = created();
    expect(added()).toMatchObject([
      { workoutId: TEST_ID.Workout, exerciseId: exercise?.id, exerciseSlug: null, position: 1 },
    ]);
    const [entered] = added();
    const cardSets = app
      .rows(TABLE_NAME.WorkoutSets)
      .filter(({ workoutExerciseId }) => workoutExerciseId === entered?.id)
      .sort((a, b) => a.position - b.position);
    expect(cardSets).toMatchObject([
      { position: 0, weight: 60, reps: 8, doneAt: null },
      { position: 1, weight: 60, reps: 6, doneAt: null },
    ]);
    expect(router.dismissTo).toHaveBeenCalledExactlyOnceWith('/workout');
    expect(message()).toBe('Создано и добавлено: Жим в Смите');
    expect(find(PART_TEST_ID.action(TOAST_TEST_ID))).toBeNull();

    m.unmount();
    m = mountWithToasts(<WorkoutScreen />);
    expect(byTestId(card(1)).textContent).toContain('Жим в Смите');
    expect(byTestId(card(1)).contains(byTestId(SET))).toBe(true);
  });

  it.each<[Locale, string]>([
    [LOCALE.Ru, 'Создано и добавлено: Press'],
    [LOCALE.En, 'Created and added: Press'],
    [LOCALE.Pl, 'Utworzono i dodano: Press'],
  ])('says it in the language of the app (%s)', (locale, said) => {
    app.seed({ [TABLE_NAME.UserSettings]: [makeSettings({ locale })] });
    openForm('Press');
    tap(Save);
    expect(message()).toBe(said);
  });

  it('that fails at the card leaves no exercise either, and can be tapped again', () => {
    openForm('Жим в Смите');
    enter(`${OPEN}-weight-field`, '60');
    for (const table of [TABLE_NAME.WorkoutExercises, TABLE_NAME.WorkoutSets]) {
      const [rows, shown] = [snapshotLocalDb(db), appStore.getState()];
      db.failOnce(`INTO ${table}`);
      tap(Save);
      expect(snapshotLocalDb(db)).toEqual(rows);
      expect(appStore.getState()).toEqual(shown);
      expect(message()).toBe('Не получилось, ничего не изменено');
      expect(router.dismissTo).not.toHaveBeenCalled();
    }
    tap(Save);
    expect([created().length, added().length]).toEqual([1, 1]);
  });

  it('after a restart both are there', () => {
    openForm('Жим в Смите');
    enter(`${OPEN}-weight-field`, '60');
    tap(Save);
    const rows = snapshotLocalDb(db);
    m.unmount();
    app.stop();
    forgetWorkoutUi();

    app = startAppHarness(CATALOG, db);
    m = mountWithToasts(<WorkoutScreen />);
    expect(snapshotLocalDb(db)).toEqual(rows);
    tap(card(1));
    expect(byTestId(card(1)).textContent).toContain('Жим в Смите');
    expect((byTestId(`${SET}-weight-field`) as HTMLInputElement).value).toBe('60');
  });
});

describe('a workout that is over', () => {
  it.each<[string, () => void, Locale, string]>([
    [
      'ended',
      () => {
        app.seed({ [TABLE_NAME.Workouts]: [makeWorkout({ finishedAt: TEST_NOW })] });
      },
      LOCALE.Ru,
      'Тренировка уже не идёт, ничего не изменено',
    ],
    [
      'is not there',
      () => {
        m.unmount();
        m = mountWithToasts(<NewWorkoutExercise workoutId={testUuid(999)} name="Приседы" />);
      },
      LOCALE.En,
      'The workout is no longer running; nothing changed',
    ],
  ])(
    'takes nothing when it %s: the message says why, and the form stays',
    (_name, end, locale, said) => {
      openForm('Приседы');
      end();
      app.seed({ [TABLE_NAME.UserSettings]: [makeSettings({ locale })] });
      const rows = snapshotLocalDb(db);
      tap(Save);
      expect(message()).toBe(said);
      expect(snapshotLocalDb(db)).toEqual(rows);
      expect(router.dismissTo).not.toHaveBeenCalled();
      expect((byTestId(Name) as HTMLTextAreaElement).value).toBe('Приседы');
    },
  );

  it('says it of «Возможно, это» too', () => {
    openForm('Приседы');
    app.seed({ [TABLE_NAME.Workouts]: [makeWorkout({ finishedAt: TEST_NOW })] });
    tap(Lookalike);
    expect(message()).toBe('Тренировка уже не идёт, ничего не изменено');
    expect(added()).toEqual([]);
    expect(router.dismissTo).not.toHaveBeenCalled();
  });
});

describe('«Возможно, это»', () => {
  it('puts the exercise found into the workout once and creates none', () => {
    openForm('Приседы');
    expect(byTestId(Lookalike).getAttribute('aria-label')).toBe('Возможно, это: Присед');
    tapTwice(Lookalike);
    // Nor does «Создать» do anything once the form is done.
    tap(Save);
    expect(added()).toMatchObject([{ exerciseSlug: SQUAT.slug, exerciseId: null, position: 1 }]);
    expect(created()).toEqual([]);
    expect(router.dismissTo).toHaveBeenCalledExactlyOnceWith('/workout');
    expect(router.replace).not.toHaveBeenCalled();
    expect(message()).toBe('Добавлено: Присед');
  });

  it('offers nothing of the archive, and nothing that has a time', () => {
    openForm('Присед');
    expect(find(Lookalike)).not.toBeNull();
    for (const name of [ARCHIVED.names.ru, HANG.name, PLANK.names.ru]) {
      typeIn(Name, name);
      expect(find(Lookalike)).toBeNull();
    }
  });
});

describe('the form', () => {
  const typeId = EXERCISE_TEST_ID.type;
  it('has no type with a time, and cardio of it begins with the distance', () => {
    openForm('Гребля');
    expect(all(typeId('' as never)).map(({ dataset }) => dataset.testid)).toEqual(
      [EXERCISE_TYPE.WeightReps, EXERCISE_TYPE.Bodyweight, EXERCISE_TYPE.Cardio].map(typeId),
    );
    tap(typeId(EXERCISE_TYPE.Cardio));
    expect(all(`${Fields}-`).map(({ dataset }) => dataset.testid)).toEqual([
      `${Fields}-${CARDIO_FIELD.Distance}`,
      `${Fields}-${CARDIO_FIELD.Reps}`,
    ]);
    enter(`${OPEN}-distance-field`, '2');
    tap(Save);
    expect(created()).toMatchObject([
      { type: 'cardio', recordsDistance: true, recordsTime: false, recordsReps: false },
    ]);
    expect(added()).toMatchObject([{ type: 'cardio', recordsDistance: true, recordsTime: false }]);
  });

  it('follows the unit chosen in it', () => {
    openForm('Жим в Смите');
    tap(`${EXERCISE_TEST_ID.Units}-${WEIGHT_UNIT.Lb}`);
    enter(`${OPEN}-weight-field`, '135');
    tap(Save);
    expect(added()).toMatchObject([{ weightUnit: 'lb' }]);
    expect(app.rows(TABLE_NAME.WorkoutSets)).toContainEqual(
      expect.objectContaining({ weight: 135, reps: null }),
    );
  });

  it('is left by «✕» with nothing created, for the workout under it', () => {
    vi.mocked(router.canGoBack).mockReturnValueOnce(true);
    openForm('Жим в Смите');
    const rows = snapshotLocalDb(db);
    tap(PART_TEST_ID.back(EXERCISE_TEST_ID.Screen));
    expect(router.back).toHaveBeenCalledOnce();
    // Nothing is under it only when the form was not opened by a tap.
    tap(PART_TEST_ID.back(EXERCISE_TEST_ID.Screen));
    expect(router.replace).toHaveBeenCalledExactlyOnceWith('/workout');
    expect(snapshotLocalDb(db)).toEqual(rows);
  });
});
