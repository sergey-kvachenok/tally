import { COMMAND_KIND } from '@tally/shared/commands';
import {
  type CardioField,
  CATALOG_TABLE,
  EXERCISE_TEST_ID,
  type Exercise,
  type ExerciseEdits,
  EXERCISE_SETS_MAX,
  namedExerciseOf,
  exerciseEditSetSchema,
  exerciseEditsSchema,
  exerciseSchema,
  type ExerciseSet,
  exerciseSetSchema,
  LIBRARY_TEST_ID,
  groupFieldsOf,
  type GroupKey,
  type MuscleGroup,
  type ExerciseType,
  TABLE_NAME,
} from '@tally/shared/model';
import {
  DEADLIFT,
  JUMP_ROPE,
  makeArchivedExercise,
  makeArchivedGroup,
  makeCatalog,
  makeExercise,
  makeExerciseEdits,
  makeExerciseEditSet,
  makeExerciseSet,
  makeFinishedWorkout,
  makeHistory,
  makeGroupPlace,
  makeOwnGroup,
  makeSettings,
  makeWorkout,
  makeWorkoutExercise,
  makeWorkoutSet,
  SQUAT,
  TEST_ID,
  TEST_NOW,
  testUuid,
} from '@tally/shared/testing';
import { router } from 'expo-router';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PART_TEST_ID, TOAST_TEST_ID } from '@/components/ui';
import { ToastHost } from '@/components/toast-host';
import { readCatalog, storeShippedCatalog } from '@/lib/db/catalog-store';
import { createSqliteReadModel } from '@/lib/db/sqlite-read-model';
import { appStore } from '@/lib/store/app-store';
import { registerDispatcher } from '@/lib/store/dispatcher-registry';
import { registerHistory } from '@/lib/store/history-reader';
import { showCatalog, shownCatalogStore } from '@/lib/store/shown-catalog-store';
import { toastStore } from '@/lib/store/toast-store';
import { GroupScreen } from '@/features/library';
import { type AppHarness, startAppHarness } from '@/testing/app-harness';
import { restartIds } from '@/testing/counted-ids';
import { mount, type Mounted } from '@/testing/render-harness';
import { gesturesOn, labelOf, withPrefix } from '@/testing/screen-gestures';

import { NewExercise } from './new-exercise';
import { StoredExercise } from './stored-exercise';

// The form of requirements 4.6 and 4.7 over the real dispatcher and SQLite. What is expected is
// written by hand from the requirements.

vi.mock('@/lib/store/new-uuid', () => import('@/testing/counted-ids'));

const { reportError } = vi.hoisted(() => ({ reportError: vi.fn() }));
vi.mock('@/lib/errors/error-sink', () => ({ reportError }));

let m: Mounted;
let h: AppHarness;

const seed: AppHarness['seed'] = (rows) => {
  h.seed(rows);
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  restartIds();
  h = startAppHarness();
  seed({ [TABLE_NAME.UserSettings]: [makeSettings()] });
});

afterEach(() => {
  m.unmount();
  h.stop();
  vi.useRealTimers();
  reportError.mockReset();
  vi.mocked(router.dismissTo).mockReset();
  vi.mocked(router.back).mockReset();
  vi.mocked(router.replace).mockReset();
  vi.mocked(router.canGoBack).mockReset();
});

const { find, byTestId, all, labels, tap, tapTwice, touch, typeIn, enter } = gesturesOn(
  () => m.container,
);
const text = (id: string) => byTestId(id).textContent;
/** One tap of − or +, as a browser reports it. */
const press = (id: string) => {
  touch(id, 'touchstart');
  act(() => {
    vi.advanceTimersByTime(100);
  });
  touch(id, 'touchend');
  tap(id);
};
const toast = () => {
  const { current } = toastStore.getState();
  if (current === null) return null;
  const { key, params = {} } = current.message;
  const [first] = Object.values(params);
  return typeof first === 'string' ? `${key} ${first}` : key;
};

const { Sets, Rest, WeightStep, Equipment, Name, Note, Save, Units, Fields } = EXERCISE_TEST_ID;
const OPEN = PART_TEST_ID.open(Sets);
const ADD = PART_TEST_ID.add(Sets);
const WEIGHT = `${OPEN}-weight-field`;
const REPS = `${OPEN}-reps-field`;
const TIME = `${OPEN}-timeSec-field`;
const DISTANCE = `${OPEN}-distance-field`;
const REST = `${Rest}-field`;
const STEP_FOLD = PART_TEST_ID.toggle(WeightStep);
const EQUIPMENT_FOLD = PART_TEST_ID.toggle(Equipment);
const shown = (id: string) => (byTestId(id) as HTMLInputElement).value;
/** Each set of the list as it is read: the open one from its fields. */
const list = () =>
  all(`${Sets}-`)
    .map((element) => element.getAttribute('data-testid') ?? '')
    .filter((id) => id === OPEN || /-\d+$/.test(id))
    .map((id) =>
      id === OPEN
        ? [WEIGHT, DISTANCE, TIME, REPS]
            .filter((field) => find(field) !== null)
            .map((field) => shown(field) || '—')
            .join(' ')
        : labelOf(byTestId(id)),
    );

const openNew = (given: { name?: string; group?: GroupKey } = {}) => {
  m = mount(<NewExercise name={given.name ?? ''} group={given.group ?? null} />);
};
const openOwn = (exercise: Exercise, ...sets: readonly ExerciseSet[]) => {
  seed({ [TABLE_NAME.Exercises]: [exercise], [TABLE_NAME.ExerciseSets]: sets });
  m = mount(<StoredExercise id={exercise.id} />);
};
const stored = () => {
  const model = createSqliteReadModel(h.db);
  return {
    // The rows' own fields, without their clocks.
    exercises: model.rows(TABLE_NAME.Exercises).map((row) => exerciseSchema.parse(row)),
    sets: model
      .rows(TABLE_NAME.ExerciseSets)
      .map((row) => exerciseSetSchema.parse(row))
      .sort((a, b) => a.position - b.position),
  };
};
const chooseType = (type: ExerciseType) => {
  tap(EXERCISE_TEST_ID.type(type));
};
const isChosen = (id: string) => byTestId(id).getAttribute('aria-selected') === 'true';

/** What stands in a row of a group of the library, null without it; a marked one has it twice, once. */
const rowIn = (group: MuscleGroup, id: string): string | null => {
  const screen = mount(<GroupScreen groupKey={group} />);
  const row = screen.container.querySelector(`[data-testid="${LIBRARY_TEST_ID.exercise(id)}"]`);
  const shownText = row?.textContent ?? null;
  screen.unmount();
  return shownText;
};
/** «Отменить» of the message on screen; the form is gone, as after its gesture. */
const undo = () => {
  if (find(PART_TEST_ID.action(TOAST_TEST_ID)) === null) {
    m.unmount();
    m = mount(<ToastHost />);
  }
  tap(PART_TEST_ID.action(TOAST_TEST_ID));
};

const NO_VALUES = {
  weight: null,
  weightUnit: null,
  distance: null,
  distanceUnit: null,
  reps: null,
  timeSec: null,
};

describe('the choice of the group', () => {
  const MINE = makeOwnGroup({ id: testUuid(801), name: 'Мои базовые' });
  const GONE = makeOwnGroup({ id: testUuid(802), name: 'Старая' });
  const choice = EXERCISE_TEST_ID.group;

  beforeEach(() => {
    seed({
      [TABLE_NAME.OwnGroups]: [MINE, GONE],
      [TABLE_NAME.ArchivedGroups]: [
        makeArchivedGroup({ id: testUuid(811), ...groupFieldsOf(GONE.id) }),
        makeArchivedGroup({ id: testUuid(812), ...groupFieldsOf('chest') }),
      ],
    });
  });

  it('has the own groups beside the muscle groups, and none of the archive', () => {
    openNew({ name: 'Жим', group: MINE.id });
    expect(labelOf(byTestId(choice(MINE.id)))).toBe('Мои базовые');
    expect(isChosen(choice(MINE.id))).toBe(true);
    expect([find(choice(GONE.id)), find(choice('chest'))]).toEqual([null, null]);
    tap(Save);
    expect(stored().exercises).toMatchObject([{ muscleGroup: null, ownGroupId: MINE.id }]);
    expect(router.dismissTo).toHaveBeenCalledWith(`/(tabs)/library/${MINE.id}`);
  });

  it('has them in the order the user put them in', () => {
    const place = (group: GroupKey, position: number) =>
      makeGroupPlace({ id: testUuid(820 + position), ...groupFieldsOf(group), position });
    seed({ [TABLE_NAME.GroupPlaces]: [place(MINE.id, 0), place('triceps', 1)] });
    openNew({ name: 'Жим' });
    expect(labels(choice('')).slice(0, 3)).toEqual(['Мои базовые', 'Трицепс', 'Верх спины']);
  });

  it('one group at a time: a group of the other kind takes the place, a second tap takes it off', () => {
    openNew({ name: 'Жим', group: MINE.id });
    tap(choice('biceps'));
    expect([isChosen(choice(MINE.id)), isChosen(choice('biceps'))]).toEqual([false, true]);
    tap(choice(MINE.id));
    expect([isChosen(choice(MINE.id)), isChosen(choice('biceps'))]).toEqual([true, false]);
    tap(choice(MINE.id));
    tap(Save);
    expect(stored().exercises).toMatchObject([{ muscleGroup: null, ownGroupId: null }]);
    expect(router.dismissTo).toHaveBeenCalledWith('/(tabs)/library/none');
  });

  it('a form asked for in a group of the archive, or in none there is, begins without a group', () => {
    for (const group of [GONE.id, 'chest', 'no-such-group']) {
      openNew({ name: 'Жим', group });
      expect(text(EXERCISE_TEST_ID.Screen)).toContain('без группы');
      m.unmount();
    }
    openNew();
  });
});

describe('a group that is in the archive', () => {
  const QUADS = makeArchivedGroup({ id: testUuid(812), ...groupFieldsOf('quads') });
  const { Reset, group } = EXERCISE_TEST_ID;
  const GROUP_FIELDS = ['muscleGroup', 'ownGroupId', 'changesGroup', 'type'] as const;
  const editsOfGroup = () =>
    createSqliteReadModel(h.db)
      .rows(TABLE_NAME.ExerciseEdits)
      .map((row) => GROUP_FIELDS.map((field) => row[field]));
  const openSquat = (edits: Partial<ExerciseEdits>) => {
    storeShippedCatalog(h.db, makeCatalog(1, SQUAT));
    showCatalog(shownCatalogStore, readCatalog(h.db));
    seed({
      [TABLE_NAME.ArchivedGroups]: [QUADS],
      [TABLE_NAME.ExerciseEdits]: [makeExerciseEdits({ exerciseSlug: 'squat', ...edits })],
    });
    m = mount(<StoredExercise id="squat" />);
  };
  afterEach(() => {
    shownCatalogStore.setState({ catalog: null });
  });

  it('is not chosen when the type of the catalog is, and the save is without a group', () => {
    openSquat({ type: 'cardio', recordsTime: true, changesCardioFields: true });
    chooseType('weight_reps');
    expect(text(EXERCISE_TEST_ID.Screen)).toContain('без группы');
    expect(text(EXERCISE_TEST_ID.Screen)).not.toContain('Квадрицепс');
    tap(Save);
    expect(editsOfGroup()).toEqual([[null, null, true, null]]);
    expect(router.dismissTo).toHaveBeenCalledWith('/(tabs)/library/none');
  });

  it('gets the exercise of an open form by a new catalog, and what was typed stays', () => {
    openSquat({});
    // «Квадрицепс» is live, and the group the next catalog has the squat in is not.
    seed({
      [TABLE_NAME.ArchivedGroups]: [{ ...QUADS, muscleGroup: 'chest' }],
    });
    m.unmount();
    m = mount(<StoredExercise id="squat" />);
    enter(Note, 'Пояс');
    act(() => {
      storeShippedCatalog(h.db, makeCatalog(2, { ...SQUAT, muscleGroup: 'chest' }));
      showCatalog(shownCatalogStore, readCatalog(h.db));
      // Anything that renders the open form again.
      appStore.setState({ ownGroups: {} });
    });
    expect(find(EXERCISE_TEST_ID.Archived)).toBeNull();
    expect(shown(Note)).toBe('Пояс');
  });

  it('is left by an open form when it goes there, and the save is taken', () => {
    openNew({ name: 'Жим', group: 'quads' });
    expect(isChosen(group('quads'))).toBe(true);
    act(() => {
      seed({ [TABLE_NAME.ArchivedGroups]: [QUADS] });
    });
    expect(find(group('quads'))).toBeNull();
    expect(text(EXERCISE_TEST_ID.Screen)).not.toContain('Квадрицепс');
    tap(Save);
    expect(stored().exercises).toMatchObject([{ name: 'Жим', muscleGroup: null }]);
  });

  it('makes «without a group» an edit to reset once it is back, in the open form too', () => {
    openSquat({ changesGroup: true });
    expect(find(Reset)).toBeNull();
    act(() => {
      h.dispatch({
        kind: COMMAND_KIND.UnarchiveGroup,
        payload: { muscleGroup: 'quads', ownGroupId: null },
      });
    });
    expect(find(Reset)).not.toBeNull();
  });
});

describe('a new exercise', () => {
  it('of weight and repetitions is stored with everything the form holds', () => {
    openNew({ group: 'chest' });
    enter(Name, '  Жим в Смите ');
    enter(WEIGHT, '102,5');
    enter(REPS, '8');
    tap(ADD);
    enter(REPS, '6');
    enter(REST, '2.30');
    tap(STEP_FOLD);
    tap(`${WeightStep}-5`);
    tap(EQUIPMENT_FOLD);
    tap(`${Equipment}-machine`);
    tap(STEP_FOLD);
    tap(`${WeightStep}-1`);
    enter(Note, ' Скамья на 3 \n');
    tap(EXERCISE_TEST_ID.group('triceps'));
    tap(Save);

    const { exercises, sets } = stored();
    expect(exercises).toEqual([
      {
        id: testUuid(601),
        name: 'Жим в Смите',
        type: 'weight_reps',
        muscleGroup: 'triceps',
        ownGroupId: null,
        recordsDistance: false,
        recordsTime: false,
        recordsReps: false,
        equipment: 'machine',
        ownEquipment: null,
        usesOwnEquipment: false,
        weightUnit: null,
        weightStep: 1,
        ownWeightStep: null,
        usesOwnWeightStep: false,
        weightStepUnit: 'kg',
        distanceUnit: null,
        timerMode: null,
        restSec: 150,
        note: 'Скамья на 3',
      },
    ]);
    const set = { ...NO_VALUES, exerciseId: testUuid(601) };
    const weight = { weight: 102.5, weightUnit: 'kg' };
    expect(sets).toEqual([
      { ...set, ...weight, id: testUuid(602), position: 0, reps: 8, isCustomized: false },
      { ...set, ...weight, id: testUuid(603), position: 1, reps: 6, isCustomized: true },
    ]);
    expect(router.dismissTo).toHaveBeenCalledExactlyOnceWith('/(tabs)/library/triceps');
    expect(toast()).toBe('toast.exerciseCreated Жим в Смите');
    expect(h.applied()).toBe(1);
  });

  it('of the body’s own weight takes an added weight on both sides of 0, and no equipment', () => {
    openNew({ name: 'Подтягивания' });
    chooseType('bodyweight');
    expect(find(EQUIPMENT_FOLD)).toBeNull();
    expect(text(EXERCISE_TEST_ID.Screen)).toContain('Довесок,\u00A0кг');
    expect(text(EXERCISE_TEST_ID.Screen)).toContain('Довесок: + пояс с блином');
    enter(WEIGHT, '+10');
    expect(shown(WEIGHT)).toBe('+10');
    enter(WEIGHT, '-12,5');
    expect(shown(WEIGHT)).toBe('−12,5');
    tap(Save);
    const { exercises, sets } = stored();
    expect(exercises[0]).toMatchObject({ type: 'bodyweight', muscleGroup: null, restSec: null });
    expect(sets).toHaveLength(1);
    expect(sets[0]).toMatchObject({ weight: -12.5, weightUnit: 'kg', reps: null, timeSec: null });
    expect(router.dismissTo).toHaveBeenCalledWith('/(tabs)/library/none');
  });

  it('of a time has one number, no unit and no weight step', () => {
    openNew({ name: 'Вис' });
    chooseType('time');
    for (const id of [Units, STEP_FOLD, EQUIPMENT_FOLD, WEIGHT, REPS]) expect(find(id)).toBeNull();
    enter(TIME, '1,30');
    expect(shown(TIME)).toBe('1:30');
    tap(Save);
    expect(stored().exercises[0]).toMatchObject({ type: 'time', name: 'Вис' });
    expect(stored().sets[0]).toMatchObject({ ...NO_VALUES, timeSec: 90 });
  });

  it('has nothing to delete, archive or reset', () => {
    openNew({ name: 'Жим' });
    const { Delete, Archive, Reset } = EXERCISE_TEST_ID;
    expect([find(Delete), find(Archive), find(Reset)]).toEqual([null, null, null]);
  });

  it('cannot be created without a name', () => {
    openNew();
    expect(byTestId(Save).getAttribute('aria-disabled')).toBe('true');
    enter(Name, '   ');
    tap(Save);
    expect(stored().exercises).toEqual([]);
    enter(Name, 'Ж');
    expect(byTestId(Save).getAttribute('aria-disabled')).not.toBe('true');
  });

  it('opens with a typed text of any length as a name that fits', () => {
    openNew({ name: 'ж'.repeat(80) });
    expect(shown(Name)).toBe('ж'.repeat(60));
    m.unmount();
    // An emoji across the limit is left out whole; half of one could not be stored.
    openNew({ name: `${'ж'.repeat(59)}💪` });
    tap(Save);
    expect(stored().exercises[0]?.name).toBe('ж'.repeat(59));
    expect((byTestId(Name) as HTMLTextAreaElement).maxLength).toBe(60);
    expect((byTestId(Note) as HTMLTextAreaElement).maxLength).toBe(2_000);
  });

  it('has a name of one paragraph', () => {
    openNew();
    typeIn(Name, 'Жим\nлёжа');
    expect(shown(Name)).toBe('Жим лёжа');
  });

  it('is created once by two fast taps', () => {
    openNew({ name: 'Жим' });
    tap(Save);
    tap(Save);
    expect(stored().exercises).toHaveLength(1);
    expect(h.applied()).toBe(1);
    expect(router.dismissTo).toHaveBeenCalledTimes(1);
  });

  it('says so when it could not be stored, and can be saved again', () => {
    openNew({ name: 'Жим' });
    registerDispatcher(null);
    tap(Save);
    expect(toast()).toBe('toast.gestureFailed');
    expect(router.dismissTo).not.toHaveBeenCalled();
    registerDispatcher(h.dispatch, h.gesture);
    tap(Save);
    expect(stored().exercises).toHaveLength(1);
  });
});

// Requirements 4.6.
describe('«Возможно, это»', () => {
  const { Lookalike } = LIBRARY_TEST_ID;
  beforeEach(() => {
    storeShippedCatalog(h.db, makeCatalog(1, SQUAT, DEADLIFT));
    showCatalog(shownCatalogStore, readCatalog(h.db));
  });
  afterEach(() => {
    shownCatalogStore.setState({ catalog: null });
  });

  it('comes under a name that looks like one of the library, and opens that one in place of the form', () => {
    openNew({ name: 'При' });
    expect(find(Lookalike)).toBeNull();
    typeIn(Name, 'Присес');
    expect(text(Lookalike)).toBe('Возможно, это: Присед');
    expect(labelOf(byTestId(Lookalike))).toBe('Возможно, это: Присед');
    m.reset();
    typeIn(Name, 'Присед');
    typeIn(Name, 'Приседы');
    // Typing renders the row no more while it says the same.
    expect(m.renders.get('Lookalike') ?? 0).toBe(0);
    tap(Lookalike);
    expect(router.replace).toHaveBeenCalledExactlyOnceWith('/exercise/squat');
    expect(stored().exercises).toEqual([]);
    typeIn(Name, 'Приседания со штангой');
    expect(find(Lookalike)).toBeNull();
  });

  it('knows the own exercises and not the ones in the archive', () => {
    const boat = makeExercise({ id: testUuid(61), name: 'Лодка' });
    seed({
      [TABLE_NAME.Exercises]: [makeExercise({ name: 'Йога' }), boat],
      [TABLE_NAME.ArchivedExercises]: [
        makeArchivedExercise(),
        makeArchivedExercise({ id: testUuid(62), ...namedExerciseOf(boat.id, true) }),
      ],
    });
    openNew({ name: 'йога' });
    tap(Lookalike);
    expect(router.replace).toHaveBeenCalledWith(`/exercise/${TEST_ID.Exercise}`);
    for (const name of ['Присед', 'Лодка']) {
      typeIn(Name, name);
      expect(find(Lookalike)).toBeNull();
    }
  });

  it('is not on the form of an exercise that is there', () => {
    seed({ [TABLE_NAME.Exercises]: [makeExercise({ id: testUuid(61), name: 'Тяга' })] });
    openOwn(makeExercise({ name: 'Присед' }), makeExerciseSet());
    expect(find(Lookalike)).toBeNull();
    m.unmount();
    m = mount(<StoredExercise id="squat" />);
    expect(shown(Name)).toBe('Присед');
    enter(Name, 'Становая тяга');
    expect(find(Lookalike)).toBeNull();
  });
});

describe('the field being typed in', () => {
  it('is taken by «Создать»', () => {
    openNew({ name: 'Жим' });
    typeIn(WEIGHT, '80');
    tap(Save);
    expect(stored().sets[0]).toMatchObject({ weight: 80, weightUnit: 'kg' });
  });

  it('that is refused stops «Создать», and the message says why', () => {
    openNew({ name: 'Жим' });
    typeIn(REPS, '8,5');
    tap(Save);
    expect(toast()).toBe('toast.wrongWhole');
    expect(stored().exercises).toEqual([]);
    expect(router.dismissTo).not.toHaveBeenCalled();
    tap(Save);
    expect(stored().sets[0]).toMatchObject({ reps: null });
  });

  it('is stepped by a tap of «+», and «Создать» right after it takes the number', () => {
    openNew({ name: 'Жим' });
    typeIn(WEIGHT, '80');
    press(`${OPEN}-weight-more`);
    tap(Save);
    expect(stored().sets[0]).toMatchObject({ weight: 82.5, weightUnit: 'kg' });
  });

  it('of an own step is taken by «Создать» too', () => {
    openNew({ name: 'Жим' });
    tap(STEP_FOLD);
    tap(`${WeightStep}-own`);
    typeIn(`${WeightStep}-own-field`, '7,5');
    tap(Save);
    expect(stored().exercises[0]).toMatchObject({ ownWeightStep: 7.5, usesOwnWeightStep: true });
  });

  it('is taken before a tap that would read or remove it', () => {
    openNew({ name: 'Жим' });
    typeIn(WEIGHT, '100');
    tap(`${Units}-lb`);
    expect(shown(WEIGHT)).toBe('220');
    typeIn(WEIGHT, '225');
    tap(ADD);
    expect(list()).toEqual(['Подход 1: Вес, lb 225; Повторы —', '225 —']);
    typeIn(WEIGHT, 'x');
    tap(PART_TEST_ID.row(Sets, 0));
    expect(toast()).toBe('toast.wrongNumber');
    expect(list()).toEqual(['Подход 1: Вес, lb 225; Повторы —', '225 —']);
  });
});

describe('a number that is not taken', () => {
  // Requirements 4.6 «Ввод с клавиатуры», the bounds of 2.3.
  it.each<[string, ExerciseType, string, string, string]>([
    ['a weight', 'weight_reps', WEIGHT, '1,2,3', 'toast.wrongNumber'],
    ['a weight below 0', 'weight_reps', WEIGHT, '-5', 'toast.wrongNumber'],
    ['a weight over the most', 'weight_reps', WEIGHT, '1000,01', 'toast.tooLarge 1000'],
    ['an added weight', 'bodyweight', WEIGHT, '+-5', 'toast.wrongAddedWeight'],
    ['an added weight over the most', 'bodyweight', WEIGHT, '301', 'toast.tooLarge +300'],
    ['an added weight below the least', 'bodyweight', WEIGHT, '-301', 'toast.tooSmall −300'],
    ['repetitions', 'weight_reps', REPS, '5,5', 'toast.wrongWhole'],
    ['no repetitions', 'weight_reps', REPS, '0', 'toast.tooSmall 1'],
    ['repetitions over the most', 'weight_reps', REPS, '10000', 'toast.tooLarge 9999'],
    ['a time', 'time', TIME, '1:75', 'toast.wrongTime'],
    ['a time below the least', 'time', TIME, '4', 'toast.tooSmall 0:05'],
    ['a time over the most', 'time', TIME, '1441:00', 'toast.tooLarge 1440:00'],
    ['a distance', 'cardio', DISTANCE, '-1', 'toast.wrongNumber'],
    ['a distance of three decimals', 'cardio', DISTANCE, '42,195', 'toast.wrongNumber'],
    ['a distance over the most', 'cardio', DISTANCE, '1000,1', 'toast.tooLarge 1000'],
    ['a time of cardio below the least', 'cardio', TIME, '4', 'toast.tooSmall 0:05'],
    ['a rest', 'time', REST, 'x', 'toast.wrongTime'],
    ['a rest below the least', 'time', REST, '3', 'toast.tooSmall 0:05'],
  ])('%s: the number there was stays', (_name, type, field, typed, message) => {
    openNew({ name: 'Жим' });
    chooseType(type);
    const before = shown(field);
    enter(field, typed);
    expect(toast()).toBe(message);
    expect(shown(field)).toBe(before);
  });

  it('an own step: what there was stays', () => {
    openNew();
    tap(STEP_FOLD);
    for (const [typed, message] of [
      ['x', 'toast.wrongNumber'],
      ['0', 'toast.tooSmall 0,01'],
      ['50,01', 'toast.tooLarge 50'],
    ] as const) {
      tap(`${WeightStep}-own`);
      enter(`${WeightStep}-own-field`, typed);
      expect(toast()).toBe(message);
      expect(text(`${WeightStep}-own`)).toBe('свой');
      expect(isChosen(`${WeightStep}-2.5`)).toBe(true);
    }
  });
});

describe('the numbers', () => {
  it('step by their steps, from an empty value and down to the least', () => {
    openNew();
    press(`${OPEN}-weight-more`);
    expect(shown(WEIGHT)).toBe('2,5');
    press(`${OPEN}-weight-less`);
    press(`${OPEN}-weight-less`);
    expect(shown(WEIGHT)).toBe('0');
    press(`${OPEN}-reps-more`);
    press(`${OPEN}-reps-less`);
    expect(shown(REPS)).toBe('1');
    enter(WEIGHT, '999');
    press(`${OPEN}-weight-more`);
    expect(shown(WEIGHT)).toBe('999');
    press(PART_TEST_ID.more(Rest));
    expect(shown(REST)).toBe('1:45');
    chooseType('bodyweight');
    press(`${OPEN}-weight-less`);
    expect(shown(WEIGHT)).toBe('−2,5');
    chooseType('time');
    press(`${OPEN}-timeSec-more`);
    press(`${OPEN}-timeSec-more`);
    expect(shown(TIME)).toBe('0:10');
  });

  it('are empty once their field is', () => {
    openNew({ name: 'Жим' });
    enter(WEIGHT, '50');
    enter(WEIGHT, '');
    enter(REST, '2:00');
    enter(REST, '');
    expect(shown(REST)).toBe('');
    expect((byTestId(REST) as HTMLInputElement).placeholder).toBe('—');
    tap(Save);
    expect(stored().sets[0]).toMatchObject(NO_VALUES);
    expect(stored().exercises[0]).toMatchObject({ restSec: null });
  });

  it('a rest may be none', () => {
    openNew({ name: 'Жим' });
    enter(REST, '0');
    tap(Save);
    expect(stored().exercises[0]).toMatchObject({ restSec: 0 });
  });
});

describe('the list of sets', () => {
  it('a change reaches the later sets that were not changed by themselves', () => {
    openNew();
    enter(WEIGHT, '100');
    tap(ADD);
    tap(ADD);
    tap(PART_TEST_ID.row(Sets, 1));
    enter(WEIGHT, '90');
    tap(PART_TEST_ID.row(Sets, 0));
    enter(REPS, '5');
    enter(WEIGHT, '105');
    expect(list()).toEqual([
      '105 5',
      'Подход 2: Вес, кг 90; Повторы —',
      'Подход 3: Вес, кг 105; Повторы 5',
    ]);
  });

  it('a removed set gives its place to the next, and the only one stays', () => {
    openNew();
    expect(find(PART_TEST_ID.delete(OPEN))).toBeNull();
    enter(REPS, '5');
    tap(ADD);
    enter(REPS, '4');
    tap(PART_TEST_ID.row(Sets, 0));
    tap(PART_TEST_ID.delete(OPEN));
    expect(list()).toEqual(['— 4']);
    expect(find(PART_TEST_ID.delete(OPEN))).toBeNull();
  });

  it('takes no more than fifty, and says so', () => {
    const almostAll = Array.from({ length: EXERCISE_SETS_MAX - 1 }, (_, position) =>
      makeExerciseSet({ id: testUuid(700 + position), position }),
    );
    openOwn(makeExercise(), ...almostAll);
    expect(byTestId(ADD).getAttribute('aria-disabled')).not.toBe('true');
    tap(ADD);
    expect(byTestId(ADD).getAttribute('aria-disabled')).toBe('true');
    expect(text(EXERCISE_TEST_ID.Screen)).toContain('Не больше 50 подходов');
    tap(ADD);
    tap(Save);
    expect(stored().sets).toHaveLength(50);
  });

  it('renders only the rows a step changes', () => {
    openNew();
    tap(ADD);
    enter(REPS, '5');
    tap(ADD);
    tap(ADD);
    m.reset();
    enter(REPS, '6');
    expect(m.renders.get('SetRow') ?? 0).toBe(0);
  });

  it('another type empties it; the number of sets stays once the user changed it', () => {
    openNew();
    enter(REPS, '5');
    chooseType('time');
    expect(list()).toEqual(['—']);
    tap(ADD);
    chooseType('weight_reps');
    expect(list()).toEqual(['— —', 'Подход 2: Вес, кг —; Повторы —']);
  });
});

describe('the unit', () => {
  it('reads the weights again by the step of the new unit, and drops the steps of the old', () => {
    openNew({ name: 'Жим' });
    enter(WEIGHT, '102,5');
    tap(STEP_FOLD);
    tap(`${WeightStep}-1`);
    expect(text(STEP_FOLD)).toBe('1 кг');
    tap(`${Units}-lb`);
    expect(shown(WEIGHT)).toBe('225');
    expect(text(STEP_FOLD)).toBe('5 lb');
    tap(Save);
    expect(stored().exercises[0]).toMatchObject({ weightUnit: 'lb', weightStep: null });
    expect(stored().sets[0]).toMatchObject({ weight: 225, weightUnit: 'lb' });
  });

  it('has its own bounds, and a number at one still fits in the other unit', () => {
    openNew({ name: 'Жим' });
    enter(WEIGHT, '1000');
    tap(`${Units}-lb`);
    expect(shown(WEIGHT)).toBe('2205');
    enter(WEIGHT, '2206');
    expect(toast()).toBe('toast.tooLarge 2205');
    tap(STEP_FOLD);
    tap(`${WeightStep}-own`);
    enter(`${WeightStep}-own-field`, '111');
    expect(toast()).toBe('toast.tooLarge 110');
    tap(`${Units}-kg`);
    expect(shown(WEIGHT)).toBe('1000');
    tap(Save);
    expect(stored().sets[0]).toMatchObject({ weight: 1000, weightUnit: 'kg' });
    m.unmount();
    openNew({ name: 'Подтягивания' });
    chooseType('bodyweight');
    enter(WEIGHT, '-300');
    tap(`${Units}-lb`);
    expect(shown(WEIGHT)).toBe('−660');
    enter(WEIGHT, '661');
    expect(toast()).toBe('toast.tooLarge +660');
  });

  it('that is already shown is not chosen by a tap: the exercise goes on following the settings', () => {
    openNew({ name: 'Жим' });
    enter(WEIGHT, '100');
    tap(`${Units}-kg`);
    tap(Save);
    const [exercise] = stored().exercises;
    expect(exercise).toMatchObject({ weightUnit: null });
    m.unmount();
    seed({ [TABLE_NAME.UserSettings]: [makeSettings({ weightUnit: 'lb' })] });
    m = mount(<StoredExercise id={exercise?.id ?? ''} />);
    expect(isChosen(`${Units}-lb`)).toBe(true);
    expect(list()).toEqual(['220 —']);
  });
});

describe('a new cardio exercise', () => {
  /** Chooses just `fields`; a new one has the distance and the time. */
  const choose = (...fields: readonly CardioField[]) => {
    for (const field of ['reps', 'time', 'distance'] as const) {
      const isOn = byTestId(`${Fields}-${field}`).getAttribute('aria-checked') === 'true';
      if (fields.includes(field) && !isOn) tap(`${Fields}-${field}`);
    }
    for (const field of ['reps', 'time', 'distance'] as const) {
      const isOn = byTestId(`${Fields}-${field}`).getAttribute('aria-checked') === 'true';
      if (!fields.includes(field) && isOn) tap(`${Fields}-${field}`);
    }
  };
  const columns = () =>
    [...m.container.querySelectorAll(`${withPrefix(`${OPEN}-`)} input`)].map((element) =>
      element.getAttribute('data-testid'),
    );
  const openCardio = () => {
    openNew({ name: 'Бег', group: 'quads' });
    chooseType('cardio');
  };

  it('records a distance and a time, and has no group, equipment or weight step', () => {
    openCardio();
    expect(columns()).toEqual([DISTANCE, TIME]);
    const screen = text(EXERCISE_TEST_ID.Screen);
    for (const said of ['Что записывать', '#кммин:сек', 'Дистанция,\u00A0км', 'Таймер подхода']) {
      expect(screen).toContain(said);
    }
    expect(screen).not.toContain('Группа');
    for (const id of [STEP_FOLD, EQUIPMENT_FOLD, WEIGHT]) expect(find(id)).toBeNull();
    enter(DISTANCE, '5,25');
    enter(TIME, '30:00');
    tap(Save);
    expect(stored().exercises[0]).toMatchObject({
      type: 'cardio',
      muscleGroup: null,
      recordsDistance: true,
      recordsTime: true,
      recordsReps: false,
      distanceUnit: null,
      timerMode: null,
    });
    expect(stored().sets[0]).toMatchObject({
      ...NO_VALUES,
      distance: 5.25,
      distanceUnit: 'km',
      timeSec: 1800,
    });
    expect(router.dismissTo).toHaveBeenCalledWith('/(tabs)/library/cardio');
  });

  // Requirements 2.1 and 4.6: each choice shows and saves its fields, in one order.
  const D = { distance: 5, distanceUnit: 'km' };
  const T = { timeSec: 600 };
  const R = { reps: 40 };
  it.each<[readonly CardioField[], readonly string[], object, boolean, boolean]>([
    [['distance'], [DISTANCE], D, true, false],
    [['time'], [TIME], T, false, true],
    [['reps'], [REPS], R, false, false],
    [['distance', 'time'], [DISTANCE, TIME], { ...D, ...T }, true, true],
    [['distance', 'reps'], [DISTANCE, REPS], { ...D, ...R }, true, false],
    [['time', 'reps'], [TIME, REPS], { ...T, ...R }, false, true],
    [['distance', 'time', 'reps'], [DISTANCE, TIME, REPS], { ...D, ...T, ...R }, true, true],
  ])('of %s', (fields, shownFields, values, hasUnit, hasTimer) => {
    openCardio();
    tap(`${Fields}-reps`);
    enter(DISTANCE, '5');
    enter(TIME, '10:00');
    enter(REPS, '40');
    choose(...fields);
    expect(columns()).toEqual(shownFields);
    expect(find(`${Units}-mi`) !== null).toBe(hasUnit);
    expect(find(EXERCISE_TEST_ID.timer('until_stopped')) !== null).toBe(hasTimer);
    tap(Save);
    expect(stored().exercises[0]).toMatchObject({
      recordsDistance: fields.includes('distance'),
      recordsTime: fields.includes('time'),
      recordsReps: fields.includes('reps'),
    });
    expect(stored().sets[0]).toMatchObject({ ...NO_VALUES, ...values });
  });

  it('keeps its last field, and says so', () => {
    openCardio();
    tap(`${Fields}-time`);
    tap(`${Fields}-distance`);
    expect(toast()).toBe('toast.lastField');
    expect(columns()).toEqual([DISTANCE]);
  });

  it('finds the numbers of a field that is chosen again', () => {
    openCardio();
    enter(DISTANCE, '5');
    tap(`${Fields}-distance`);
    expect(find(DISTANCE)).toBeNull();
    tap(`${Fields}-distance`);
    expect(shown(DISTANCE)).toBe('5');
  });

  it('steps the distance by 0,5 and the time by a minute, down to 0:05', () => {
    openCardio();
    press(`${OPEN}-distance-more`);
    expect(shown(DISTANCE)).toBe('0,5');
    press(`${OPEN}-distance-less`);
    press(`${OPEN}-distance-less`);
    expect(shown(DISTANCE)).toBe('0');
    press(`${OPEN}-timeSec-more`);
    expect(shown(TIME)).toBe('1:00');
    press(`${OPEN}-timeSec-more`);
    expect(shown(TIME)).toBe('2:00');
    press(`${OPEN}-timeSec-less`);
    press(`${OPEN}-timeSec-less`);
    expect(shown(TIME)).toBe('0:05');
    tap(`${Fields}-reps`);
    press(`${OPEN}-reps-more`);
    press(`${OPEN}-reps-more`);
    expect(shown(REPS)).toBe('2');
  });

  it('reads the distance in the other unit, and has the bounds of the shown one', () => {
    openCardio();
    enter(DISTANCE, '5');
    tap(`${Units}-km`);
    tap(`${Units}-mi`);
    expect(shown(DISTANCE)).toBe('3,1');
    expect(text(EXERCISE_TEST_ID.Screen)).toContain('#мимин:сек');
    enter(DISTANCE, '621,5');
    expect(toast()).toBe('toast.tooLarge 621,4');
    enter(DISTANCE, '621,4');
    tap(`${Units}-km`);
    expect(shown(DISTANCE)).toBe('1000');
    tap(`${Units}-mi`);
    tap(Save);
    expect(stored().exercises[0]).toMatchObject({ distanceUnit: 'mi', weightUnit: null });
    expect(stored().sets[0]).toMatchObject({ distance: 621.4, distanceUnit: 'mi' });
  });

  it('that keeps the shown unit goes on following the settings', () => {
    openCardio();
    tap(`${Units}-km`);
    tap(Save);
    expect(stored().exercises[0]).toMatchObject({ distanceUnit: null });
  });

  it('finds its fields and its timer, and another type its group, after a type there and back', () => {
    openCardio();
    tap(`${Fields}-reps`);
    tap(`${Fields}-distance`);
    tap(EXERCISE_TEST_ID.timer('until_stopped'));
    chooseType('weight_reps');
    expect(isChosen(EXERCISE_TEST_ID.group('quads'))).toBe(true);
    expect(find(EXERCISE_TEST_ID.timer('until_stopped'))).toBeNull();
    chooseType('cardio');
    expect(columns()).toEqual([TIME, REPS]);
    expect(isChosen(EXERCISE_TEST_ID.timer('until_stopped'))).toBe(true);
    // The last one again changes nothing that was entered.
    enter(REPS, '40');
    chooseType('cardio');
    expect(shown(REPS)).toBe('40');
  });
});

describe('the set timer', () => {
  const PLANNED = EXERCISE_TEST_ID.timer('planned');
  const COUNTING = EXERCISE_TEST_ID.timer('until_stopped');

  it('of «Время» shows an example on the time of the first set, as it changes', () => {
    openNew({ name: 'Вис' });
    expect(find(PLANNED)).toBeNull();
    chooseType('time');
    expect([isChosen(PLANNED), isChosen(COUNTING)]).toEqual([true, false]);
    expect(text(PLANNED)).toBe('По таймеруРовно 2:00, потом отдых и следующий подход сами');
    expect(text(COUNTING)).toBe('До остановкиПосле 0 счёт идёт дальше: запишется 2:36');
    expect(text(EXERCISE_TEST_ID.Screen)).toContain('Сигналы: три коротких перед началом');
    enter(TIME, '1:30');
    expect(text(PLANNED)).toContain('Ровно 1:30');
    expect(text(COUNTING)).toContain('запишется 2:06');
    tap(ADD);
    enter(TIME, '45');
    expect(text(PLANNED)).toContain('Ровно 1:30');
  });

  it('is stored as chosen, for «Время» and for cardio with a time', () => {
    openNew({ name: 'Вис' });
    chooseType('time');
    tap(COUNTING);
    tap(Save);
    expect(stored().exercises[0]).toMatchObject({ type: 'time', timerMode: 'until_stopped' });
    m.unmount();
    openOwn(makeExercise({ type: 'cardio', recordsTime: true }), makeExerciseSet());
    tap(COUNTING);
    tap(PLANNED);
    tap(Save);
    const saved = stored().exercises.find(({ type }) => type === 'cardio');
    expect(saved).toMatchObject({ timerMode: 'planned' });
  });

  it('goes with the time of cardio', () => {
    openOwn(
      makeExercise({ type: 'cardio', recordsTime: true, timerMode: 'until_stopped' }),
      makeExerciseSet({ timeSec: 60 }),
    );
    tap(`${Fields}-distance`);
    tap(`${Fields}-time`);
    tap(Save);
    expect(stored().exercises[0]).toMatchObject({ timerMode: null, recordsTime: false });
    expect(stored().sets[0]).toMatchObject(NO_VALUES);
  });
});

describe('the folded choices', () => {
  it('one is open at a time, and a choice or the title folds it', () => {
    openNew();
    tap(STEP_FOLD);
    expect(text(WeightStep)).toContain('Шаг веса, кг');
    tap(EQUIPMENT_FOLD);
    expect(find(`${WeightStep}-5`)).toBeNull();
    expect(find(`${Equipment}-barbell`)).not.toBeNull();
    tap(EQUIPMENT_FOLD);
    expect(text(Equipment)).toBe('Снарядне выбран');
    tap(STEP_FOLD);
    tap(`${WeightStep}-0.5`);
    expect(text(WeightStep)).toBe('Шаг веса0,5 кг');
  });

  it('the equipment decides the step until one is chosen, and a new one decides it again', () => {
    openNew();
    tap(EQUIPMENT_FOLD);
    tap(`${Equipment}-dumbbell`);
    expect([text(EQUIPMENT_FOLD), text(STEP_FOLD)]).toEqual(['Гантели', '2 кг']);
    tap(STEP_FOLD);
    tap(`${WeightStep}-0.5`);
    tap(EQUIPMENT_FOLD);
    tap(`${Equipment}-machine`);
    expect(text(STEP_FOLD)).toBe('5 кг');
    tap(EQUIPMENT_FOLD);
    expect(isChosen(`${Equipment}-machine`)).toBe(true);
    tap(`${Equipment}-machine`);
    expect([text(EQUIPMENT_FOLD), text(STEP_FOLD)]).toEqual(['не выбран', '2,5 кг']);
  });

  it('an own step is typed, kept beside a chosen one, chosen again and renamed', () => {
    openNew();
    const own = `${WeightStep}-own`;
    tap(STEP_FOLD);
    tap(own);
    expect((byTestId(`${own}-field`) as HTMLInputElement).placeholder).toBe('шаг');
    enter(`${own}-field`, '7.5');
    expect(text(STEP_FOLD)).toBe('7,5 кг');
    tap(STEP_FOLD);
    expect([text(own), isChosen(own)]).toEqual(['7,5', true]);
    tap(`${WeightStep}-5`);
    tap(STEP_FOLD);
    expect([text(own), isChosen(own), isChosen(`${WeightStep}-5`)]).toEqual(['7,5', false, true]);
    tap(own);
    expect(text(STEP_FOLD)).toBe('7,5 кг');
    tap(STEP_FOLD);
    tap(own);
    expect(shown(`${own}-field`)).toBe('7,5');
    enter(`${own}-field`, '1,25');
    expect(text(STEP_FOLD)).toBe('1,25 кг');
  });

  it('an emptied own step is gone, and the step is the equipment’s; without one nothing changes', () => {
    openNew({ name: 'Жим' });
    const own = `${WeightStep}-own`;
    tap(EQUIPMENT_FOLD);
    tap(`${Equipment}-machine`);
    tap(STEP_FOLD);
    tap(`${WeightStep}-1`);
    tap(STEP_FOLD);
    tap(own);
    enter(`${own}-field`, '');
    expect([text(own), isChosen(`${WeightStep}-1`)]).toEqual(['свой', true]);
    tap(own);
    enter(`${own}-field`, '7,5');
    tap(STEP_FOLD);
    tap(own);
    enter(`${own}-field`, '');
    expect([text(own), isChosen(own), isChosen(`${WeightStep}-5`)]).toEqual(['свой', false, true]);
    tap(Save);
    expect(stored().exercises[0]).toMatchObject({
      ownWeightStep: null,
      usesOwnWeightStep: false,
      weightStep: null,
    });
  });

  it('own equipment is typed, kept beside a chosen one, chosen again, renamed and emptied', () => {
    openNew({ name: 'Жим' });
    const own = `${Equipment}-own`;
    const field = `${own}-field`;
    tap(EQUIPMENT_FOLD);
    tap(own);
    enter(field, '');
    expect(text(own)).toBe('свой');
    tap(own);
    expect((byTestId(field) as HTMLInputElement).maxLength).toBe(24);
    enter(field, '  Смит ');
    expect(text(EQUIPMENT_FOLD)).toBe('Смит');
    tap(EQUIPMENT_FOLD);
    tap(`${Equipment}-barbell`);
    tap(EQUIPMENT_FOLD);
    expect([text(own), isChosen(own)]).toEqual(['Смит', false]);
    tap(own);
    expect(text(EQUIPMENT_FOLD)).toBe('Смит');
    tap(STEP_FOLD);
    tap(`${WeightStep}-1`);
    tap(EQUIPMENT_FOLD);
    tap(own);
    enter(field, '');
    expect([text(own), isChosen(own)]).toEqual(['свой', false]);
    tap(EQUIPMENT_FOLD);
    expect([text(EQUIPMENT_FOLD), text(STEP_FOLD)]).toEqual(['не выбран', '2,5 кг']);
    tap(Save);
    expect(stored().exercises[0]).toMatchObject({
      equipment: null,
      ownEquipment: null,
      usesOwnEquipment: false,
      weightStep: null,
    });
  });

  it('a tap on the title of an open own field takes it and leaves the row folded', () => {
    openNew();
    tap(EQUIPMENT_FOLD);
    tap(`${Equipment}-own`);
    typeIn(`${Equipment}-own-field`, 'Смит');
    tap(EQUIPMENT_FOLD);
    expect(text(Equipment)).toBe('СнарядСмит');
  });
});

describe('the group', () => {
  it('is named in the title, and a second tap takes it away', () => {
    openNew({ name: 'Жим', group: 'chest' });
    const chest = EXERCISE_TEST_ID.group('chest');
    expect(text(EXERCISE_TEST_ID.Screen)).toContain('Группа · Грудь');
    expect([labelOf(byTestId(chest)), isChosen(chest)]).toEqual(['Грудь', true]);
    tap(chest);
    expect(text(EXERCISE_TEST_ID.Screen)).toContain('Группа · без группы');
    tap(Save);
    expect(stored().exercises[0]).toMatchObject({ muscleGroup: null });
  });
});

describe('an own exercise', () => {
  const ROW = makeExercise({
    name: 'Тяга в Смите',
    muscleGroup: 'lats',
    ownEquipment: 'Смит',
    usesOwnEquipment: true,
    weightUnit: 'kg',
    note: 'Лямки',
  });
  const FIRST = makeExerciseSet({ weight: 101, weightUnit: 'lb', reps: 8 });
  const SECOND = makeExerciseSet({
    id: testUuid(702),
    position: 1,
    weight: 60,
    weightUnit: 'kg',
    reps: 10,
    isCustomized: true,
  });

  it('opens as it is stored, a weight of the other unit read in its own', () => {
    openOwn(ROW, FIRST, SECOND);
    expect(text(EXERCISE_TEST_ID.Screen)).toContain('Упражнение');
    expect(text(Save)).toBe('Сохранить');
    expect([shown(Name), shown(Note), text(EQUIPMENT_FOLD)]).toEqual([
      'Тяга в Смите',
      'Лямки',
      'Смит',
    ]);
    // 101 lb is 45,8 kg, by the step of 2,5 kg.
    expect(list()).toEqual(['45 8', 'Подход 2: Вес, кг 60; Повторы 10']);
  });

  it('is saved as one change: what was edited, and the untouched weight as it was stored', () => {
    openOwn(ROW, FIRST, SECOND);
    enter(Name, 'Тяга к поясу');
    enter(REPS, '9');
    enter(Note, '  ');
    tap(ADD);
    tap(PART_TEST_ID.row(Sets, 1));
    tap(PART_TEST_ID.delete(OPEN));
    tap(Save);
    const { exercises, sets } = stored();
    expect(exercises).toEqual([{ ...ROW, name: 'Тяга к поясу', note: null }]);
    expect(sets).toEqual([
      { ...FIRST, reps: 9 },
      { ...SECOND, id: testUuid(601), isCustomized: false },
    ]);
    expect(h.applied()).toBe(1);
    expect(toast()).toBe('toast.exerciseSaved Тяга к поясу');
    expect(router.dismissTo).toHaveBeenCalledWith('/(tabs)/library/lats');
  });

  it('of another type keeps as many sets as it had', () => {
    openOwn(ROW, FIRST, SECOND);
    chooseType('time');
    enter(TIME, '45');
    tap(Save);
    expect(stored().sets.map(({ timeSec, weight }) => [timeSec, weight])).toEqual([
      [45, null],
      [45, null],
    ]);
    expect(stored().exercises[0]).toMatchObject({ usesOwnEquipment: false, ownEquipment: null });
  });

  it('of another type is saved with the weight entered in it, not the stored one it looks like', () => {
    // 661 lb is shown as 300 kg; an added weight ends at 660 lb.
    const pounds = { weight: 661, weightUnit: 'lb', reps: 5 } as const;
    const exercise = makeExercise({ name: 'Жим' });
    openOwn(exercise, makeExerciseSet(pounds));
    expect(list()).toEqual(['300 5']);
    chooseType('bodyweight');
    enter(WEIGHT, '300');
    tap(Save);
    expect(stored().sets).toMatchObject([{ weight: 300, weightUnit: 'kg', reps: null }]);
    m.unmount();
    m = mount(<StoredExercise id={exercise.id} />);
    expect(isChosen(EXERCISE_TEST_ID.type('bodyweight'))).toBe(true);
    expect(list()).toEqual(['+300 —']);
  });

  it('of cardio opens as it is stored, and a save keeps the distance nobody touched', () => {
    const run = makeExercise({
      name: 'Бег в парке',
      type: 'cardio',
      recordsDistance: true,
      recordsReps: true,
      distanceUnit: 'mi',
    });
    const set = makeExerciseSet({ distance: 5, distanceUnit: 'km', reps: 3 });
    openOwn(run, set);
    expect(isChosen(`${Units}-mi`)).toBe(true);
    expect(list()).toEqual(['3,1 3']);
    enter(REPS, '4');
    tap(Save);
    expect(stored()).toEqual({ exercises: [run], sets: [{ ...set, reps: 4 }] });
    expect(router.dismissTo).toHaveBeenCalledWith('/(tabs)/library/cardio');
  });

  // Requirements 4.7. The lists it leaves and comes back to need a catalog.
  describe('deleted', () => {
    const { Delete, DeleteSheet, Archive } = EXERCISE_TEST_ID;
    /** The sheet is a window over the screen. */
    const sheet = gesturesOn(() => document.body);
    const CONFIRM = PART_TEST_ID.action(DeleteSheet);
    const CANCEL = PART_TEST_ID.cancel(DeleteSheet);
    beforeEach(() => {
      storeShippedCatalog(h.db, makeCatalog(1, SQUAT));
      showCatalog(shownCatalogStore, readCatalog(h.db));
    });
    afterEach(() => {
      shownCatalogStore.setState({ catalog: null });
    });

    it('asks first and says what will happen; «Отмена» leaves the form as it is', () => {
      openOwn(ROW, FIRST, SECOND);
      expect(find(Archive)).toBeNull();
      expect(text(Delete)).toBe('Удалить упражнение');
      enter(Name, 'Не сохранено');
      typeIn(REPS, '12');
      tap(Delete);
      expect(sheet.byTestId(DeleteSheet).textContent).toBe(
        'Удалить «Тяга в Смите»?' +
          'Упражнение удалится навсегда, в архив не попадёт' +
          'Тренировок по нему не было — история не потеряется' +
          'ОтменаУдалить',
      );
      for (const way of [CANCEL, PART_TEST_ID.outside(DeleteSheet)]) {
        if (sheet.find(DeleteSheet) === null) tap(Delete);
        sheet.tap(way);
        expect(sheet.find(DeleteSheet)).toBeNull();
      }
      expect([shown(Name), shown(REPS)]).toEqual(['Не сохранено', '12']);
      expect(stored()).toEqual({ exercises: [ROW], sets: [FIRST, SECOND] });
      expect(h.applied()).toBe(0);
    });

    describe('from the running workout', () => {
      const cards = [
        makeWorkoutExercise({ id: testUuid(810), exerciseSlug: SQUAT.slug, exerciseId: null }),
        makeWorkoutExercise({ id: testUuid(811), position: 1, exerciseId: ROW.id }),
        makeWorkoutExercise({
          id: testUuid(812),
          position: 2,
          exerciseSlug: SQUAT.slug,
          exerciseId: null,
        }),
      ];
      /** Three sets of each card, the first `done` of them done. */
      const seedWorkout = (done: number) => {
        seed({
          [TABLE_NAME.Workouts]: [makeWorkout()],
          [TABLE_NAME.WorkoutExercises]: cards,
          [TABLE_NAME.WorkoutSets]: cards.flatMap(({ id: workoutExerciseId }, card) =>
            [0, 1, 2].map((position) =>
              makeWorkoutSet({
                id: testUuid(820 + 10 * card + position),
                workoutExerciseId,
                position,
                weight: 60,
                reps: 8,
                doneAt: position < done ? TEST_NOW : null,
              }),
            ),
          ),
        });
      };
      const inWorkout = () => ({
        cards: h.rows(TABLE_NAME.WorkoutExercises),
        sets: h.rows(TABLE_NAME.WorkoutSets),
      });

      it.each([
        [0, 'Уйдёт из идущей тренировки' + 'Тренировок по нему не было — история не потеряется'],
        [2, 'Уйдёт из идущей тренировки вместе с 2 сделанными подходами'],
      ])('says that it goes from there, with %i done sets', (done, lines) => {
        openOwn(ROW, FIRST);
        act(() => {
          seedWorkout(done);
        });
        tap(Delete);
        expect(sheet.byTestId(DeleteSheet).textContent).toBe(
          `Удалить «Тяга в Смите»?Упражнение удалится навсегда, в архив не попадёт${lines}ОтменаУдалить`,
        );
      });

      it('goes from there with its sets, and «Отменить» brings the same rows back', () => {
        openOwn(ROW, FIRST);
        act(() => {
          seedWorkout(2);
        });
        const before = inWorkout();
        tap(Delete);
        sheet.tap(CONFIRM);
        const left = inWorkout();
        expect(left.cards.map(({ id, position }) => [id, position])).toEqual([
          [testUuid(810), 0],
          [testUuid(812), 1],
        ]);
        expect(left.sets).toHaveLength(6);
        undo();
        const byId = <R extends { readonly id: string }>(rows: readonly R[]) =>
          [...rows].sort((a, b) => (a.id < b.id ? -1 : 1));
        const after = inWorkout();
        expect(byId(after.cards)).toEqual(byId(before.cards));
        expect(byId(after.sets)).toEqual(byId(before.sets));
      });
    });

    it('asks with a wrong number typed too; «Отмена» says why it is not taken, «Удалить» drops it', () => {
      openOwn(ROW, FIRST);
      const before = shown(REPS);
      typeIn(REPS, 'x');
      tap(Delete);
      expect(sheet.find(DeleteSheet)).not.toBeNull();
      expect([shown(REPS), toast()]).toEqual(['x', null]);
      sheet.tap(CANCEL);
      expect([shown(REPS), toast()]).toEqual([before, 'toast.wrongWhole']);
      expect(stored()).toEqual({ exercises: [ROW], sets: [FIRST] });
      typeIn(REPS, 'x');
      tap(Delete);
      sheet.tap(CONFIRM);
      expect(stored()).toEqual({ exercises: [], sets: [] });
      m.unmount();
      expect(toast()).toBe('toast.exerciseDeleted Тяга в Смите');
      m = mount(<ToastHost />);
    });

    it('goes with its sets to the group it is stored in; «Отменить» brings all back, marked', () => {
      openOwn(ROW, FIRST, SECOND);
      // It takes a mark left before with it.
      expect(rowIn('lats', ROW.id)).toContain('Тяга в Смите');
      enter(Name, 'Не сохранено');
      tap(EXERCISE_TEST_ID.group('chest'));
      tap(Delete);
      const confirm = sheet.byTestId(CONFIRM);
      act(() => {
        confirm.click();
        confirm.click();
      });
      expect(sheet.find(DeleteSheet)).toBeNull();
      expect(stored()).toEqual({ exercises: [], sets: [] });
      expect(h.applied()).toBe(1);
      expect(router.dismissTo).toHaveBeenCalledExactlyOnceWith('/(tabs)/library/lats');
      expect(toast()).toBe('toast.exerciseDeleted Тяга в Смите');
      expect(rowIn('lats', ROW.id)).toBeNull();
      undo();
      expect(stored()).toEqual({ exercises: [ROW], sets: [FIRST, SECOND] });
      expect(rowIn('lats', ROW.id)).toBe('Тяга в СмитеТяга в Смите');
      expect(rowIn('lats', ROW.id)).toBe('Тяга в Смите');
    });

    it('says so when it could not be deleted; the form stays and can delete it again', () => {
      openOwn(ROW, FIRST);
      registerDispatcher(null);
      typeIn(REPS, '12');
      tap(Delete);
      sheet.tap(CONFIRM);
      expect(sheet.find(DeleteSheet)).toBeNull();
      expect(toast()).toBe('toast.gestureFailed');
      expect(router.dismissTo).not.toHaveBeenCalled();
      expect(shown(REPS)).toBe('12');
      registerDispatcher(h.dispatch, h.gesture);
      tap(Delete);
      sheet.tap(CONFIRM);
      expect(stored().exercises).toEqual([]);
    });
  });

  it('is read once: a change of the rows behind the open form renders nothing of it', () => {
    openOwn(ROW, FIRST, SECOND);
    m.reset();
    act(() => {
      seed({
        [TABLE_NAME.Exercises]: [{ ...ROW, name: 'Другое' }],
        [TABLE_NAME.ExerciseSets]: [{ ...FIRST, reps: 1 }],
      });
    });
    expect(m.renders.get('StoredExercise') ?? 0).toBe(0);
    expect(shown(Name)).toBe('Тяга в Смите');
  });

  it('without a set on the phone does not open, is reported, and stays as it is', () => {
    openOwn(ROW);
    expect(find(EXERCISE_TEST_ID.Screen)).toBeNull();
    expect(reportError).toHaveBeenCalledExactlyOnceWith(
      'incomplete_rows',
      expect.any(String),
      expect.any(String),
    );
    expect(stored()).toEqual({ exercises: [ROW], sets: [] });
    expect(h.applied()).toBe(0);
  });

  it('that is not there does not open, and that is no error', () => {
    m = mount(<StoredExercise id={ROW.id} />);
    expect(find(EXERCISE_TEST_ID.Screen)).toBeNull();
    expect(reportError).not.toHaveBeenCalled();
  });
});

// Requirements 4.7, 2.3: the same form over the catalog and the user's edits of it.
describe('an exercise of the catalog', () => {
  const { Reset } = EXERCISE_TEST_ID;
  const showStored = () => {
    showCatalog(shownCatalogStore, readCatalog(h.db));
  };
  const openCatalog = (slug: string, seeded: Parameters<typeof seed>[0] = {}) => {
    seed(seeded);
    m = mount(<StoredExercise id={slug} />);
  };
  const edits = () => {
    const model = createSqliteReadModel(h.db);
    return {
      rows: model.rows(TABLE_NAME.ExerciseEdits).map((row) => exerciseEditsSchema.parse(row)),
      sets: model
        .rows(TABLE_NAME.ExerciseEditSets)
        .map((row) => exerciseEditSetSchema.parse(row))
        .sort((a, b) => a.position - b.position),
    };
  };
  const catalogRows = () =>
    Object.values(CATALOG_TABLE).map((table) => h.db.all(`SELECT * FROM ${table} ORDER BY 1, 2`));
  /** Whether the row of «Присед» is marked in the group of the catalog. */
  const isMarked = () => rowIn('quads', 'squat') === 'ПриседПрисед';

  beforeEach(() => {
    storeShippedCatalog(h.db, makeCatalog(1, SQUAT, DEADLIFT, JUMP_ROPE));
    showStored();
  });
  afterEach(() => {
    shownCatalogStore.setState({ catalog: null });
  });

  it('opens as the catalog has it, with one empty set and nothing to reset', () => {
    openCatalog('deadlift');
    const screen = text(EXERCISE_TEST_ID.Screen);
    expect(screen).toContain('Упражнение');
    expect(text(Save)).toBe('Сохранить');
    expect(shown(Name)).toBe('Становая тяга');
    expect(isChosen(EXERCISE_TEST_ID.type('weight_reps'))).toBe(true);
    expect(isChosen(EXERCISE_TEST_ID.group('hamstrings'))).toBe(true);
    expect(text(EQUIPMENT_FOLD)).toContain('Штанга');
    expect(list()).toEqual(['— —']);
    expect(find(Reset)).toBeNull();
    m.unmount();
    openCatalog('jump-rope');
    expect(byTestId(`${Fields}-distance`).getAttribute('aria-checked')).toBe('false');
    expect(list()).toEqual(['— —']);
  });

  it('saved untouched is not edited, and says it is saved', () => {
    openCatalog('deadlift');
    tap(Save);
    expect(edits()).toEqual({ rows: [], sets: [] });
    expect(toast()).toBe('toast.exerciseSaved Становая тяга');
    expect(router.dismissTo).toHaveBeenCalledWith('/(tabs)/library/hamstrings');
  });

  it('is saved as one change with only what was edited; the catalog stays as it is', () => {
    const before = catalogRows();
    openCatalog('deadlift');
    enter(Name, 'Тяга');
    tap(EXERCISE_TEST_ID.group('glutes'));
    enter(WEIGHT, '100');
    tap(ADD);
    tap(Save);
    expect(edits()).toEqual({
      rows: [
        makeExerciseEdits({
          id: testUuid(602),
          exerciseSlug: 'deadlift',
          name: 'Тяга',
          muscleGroup: 'glutes',
          changesGroup: true,
        }),
      ],
      sets: [601, 603].map((id, position) =>
        makeExerciseEditSet({
          id: testUuid(id),
          editsId: testUuid(602),
          position,
          weight: 100,
          weightUnit: 'kg',
        }),
      ),
    });
    expect(catalogRows()).toEqual(before);
    expect(h.applied()).toBe(1);
    expect(router.dismissTo).toHaveBeenCalledWith('/(tabs)/library/glutes');
    expect(toast()).toBe('toast.exerciseSaved Тяга');
    m.unmount();
    openCatalog('deadlift');
    expect(shown(Name)).toBe('Тяга');
    expect(find(Reset)).not.toBeNull();
    // The name and the group of the catalog, and one empty set: nothing is edited again.
    enter(Name, 'Становая тяга');
    tap(EXERCISE_TEST_ID.group('hamstrings'));
    enter(WEIGHT, '');
    tap(PART_TEST_ID.row(Sets, 1));
    tap(PART_TEST_ID.delete(OPEN));
    tap(Save);
    expect(edits()).toEqual({ rows: [], sets: [] });
    m.unmount();
    openCatalog('deadlift');
    expect(find(Reset)).toBeNull();
  });

  it('of another type keeps one set until the user added some, as a new one does', () => {
    openCatalog('deadlift');
    chooseType('time');
    enter(TIME, '45');
    tap(Save);
    expect(edits()).toMatchObject({
      rows: [{ type: 'time', name: null, muscleGroup: null, changesGroup: false }],
      sets: [{ timeSec: 45, weight: null }],
    });
  });

  const EDITED = makeExerciseEdits({
    name: 'Присед в Смите',
    muscleGroup: 'glutes',
    changesGroup: true,
    note: 'Пояс',
    restSec: 180,
  });
  const EDITED_ROWS = {
    [TABLE_NAME.ExerciseEdits]: [EDITED],
    [TABLE_NAME.ExerciseEditSets]: [
      makeExerciseEditSet({ weight: 101, weightUnit: 'lb', reps: 5 }),
      makeExerciseEditSet({ id: testUuid(91), position: 1, reps: 3, isCustomized: true }),
    ],
  };
  const openAgain = () => {
    m.unmount();
    m = mount(
      <>
        <StoredExercise id="squat" />
        <ToastHost />
      </>,
    );
  };
  const openEdited = () => {
    openCatalog('squat', EDITED_ROWS);
    openAgain();
  };

  it('saved with one more edit keeps the rest of them and an untouched weight', () => {
    openEdited();
    expect(list()[0]).toBe('45 5');
    enter(Note, 'Пояс и стойки');
    tap(Save);
    expect(edits()).toEqual({
      rows: [{ ...EDITED, note: 'Пояс и стойки' }],
      sets: EDITED_ROWS[TABLE_NAME.ExerciseEditSets],
    });
  });

  it('is reset at once to the group of the catalog, the typed text dropped; «Отменить» brings all back', () => {
    openEdited();
    const before = edits();
    enter(Name, 'Не сохранено');
    // Refused if it were taken, which would say so over the message of the reset.
    typeIn(REST, 'abc');
    expect(text(Reset)).toBe('Сбросить свои правки');
    tap(Reset);
    tap(Reset);
    act(() => {
      byTestId(REST).blur();
    });
    expect(edits()).toEqual({ rows: [], sets: [] });
    expect(h.applied()).toBe(1);
    expect(router.dismissTo).toHaveBeenCalledExactlyOnceWith('/(tabs)/library/quads');
    expect(toast()).toBe('toast.asInCatalog Присед');
    expect([isMarked(), isMarked()]).toEqual([true, false]);
    undo();
    expect(edits()).toEqual(before);
    seed({ [TABLE_NAME.ExerciseEdits]: [makeExerciseEdits()] });
    expect(isMarked()).toBe(true);
    expect(router.dismissTo).toHaveBeenCalledOnce();
  });

  it('open again after its reset opens anew when «Отменить» brings the edits back; a save keeps them', () => {
    openEdited();
    const before = edits();
    tap(Reset);
    openAgain();
    expect(shown(Name)).toBe('Присед');
    expect(find(Reset)).toBeNull();
    enter(Name, 'Не сохранено');
    undo();
    expect(shown(Name)).toBe('Присед в Смите');
    expect(list()).toEqual(['45 5', 'Подход 2: Вес, кг —; Повторы 3']);
    expect(find(Reset)).not.toBeNull();
    // A change from elsewhere does not reach the open form.
    seed({ [TABLE_NAME.ExerciseEdits]: [{ ...EDITED, name: 'С сервера' }] });
    expect(shown(Name)).toBe('Присед в Смите');
    seed({ [TABLE_NAME.ExerciseEdits]: [EDITED] });
    tap(Save);
    expect(edits()).toEqual(before);
  });

  describe('put in the archive', () => {
    const { Archive, Delete } = EXERCISE_TEST_ID;
    const archived = () =>
      createSqliteReadModel(h.db)
        .rows(TABLE_NAME.ArchivedExercises)
        .map(({ exerciseSlug }) => exerciseSlug);

    it('goes at once, once, from its lists, with its edits kept; «Отменить» brings it back, marked', () => {
      openEdited();
      const before = edits();
      expect(find(Delete)).toBeNull();
      expect(text(Archive)).toBe('Убрать в архив');
      expect(rowIn('glutes', 'squat')).toContain('Присед в Смите');
      enter(Name, 'Не сохранено');
      tap(EXERCISE_TEST_ID.group('chest'));
      typeIn(REST, 'abc');
      tapTwice(Archive);
      act(() => {
        byTestId(REST).blur();
      });
      expect(archived()).toEqual(['squat']);
      expect(edits()).toEqual(before);
      expect(h.applied()).toBe(1);
      expect(router.dismissTo).toHaveBeenCalledExactlyOnceWith('/(tabs)/library/glutes');
      expect(toast()).toBe('toast.exerciseArchived Присед в Смите');
      expect(rowIn('glutes', 'squat')).toBeNull();
      undo();
      expect(archived()).toEqual([]);
      expect(edits()).toEqual(before);
      expect(rowIn('glutes', 'squat')).toBe('Присед в СмитеПрисед в Смите');
    });

    // Requirements 4.7: an own one that was in a workout of the history.
    describe('an own one with a finished workout', () => {
      const ROW = makeExercise({ name: 'Тяга в Смите', muscleGroup: 'lats' });
      const PAST = makeFinishedWorkout({ id: testUuid(850) });
      const pastCard = makeWorkoutExercise({ id: testUuid(851), workoutId: PAST.id });
      const ownArchived = () => h.rows(TABLE_NAME.ArchivedExercises).map((row) => row.exerciseId);
      const { DeleteSheet } = EXERCISE_TEST_ID;

      it('has «Убрать в архив» in place of «Удалить упражнение»; it goes, and comes back by «Отменить»', () => {
        seed({
          [TABLE_NAME.Exercises]: [ROW],
          [TABLE_NAME.Workouts]: [PAST, makeWorkout()],
          [TABLE_NAME.WorkoutExercises]: [pastCard, makeWorkoutExercise()],
        });
        openOwn(ROW, makeExerciseSet());
        const before = stored();
        expect(find(Delete)).toBeNull();
        expect(labelOf(byTestId(Archive)) ?? text(Archive)).toBe('Убрать в архив');
        enter(Name, 'Не сохранено');
        tapTwice(Archive);
        expect(ownArchived()).toEqual([ROW.id]);
        expect(stored()).toEqual(before);
        expect(router.dismissTo).toHaveBeenCalledExactlyOnceWith('/(tabs)/library/lats');
        expect(toast()).toBe('toast.exerciseArchived Тяга в Смите');
        expect(rowIn('lats', ROW.id)).toBeNull();
        // It stays in the workout that runs and in the one that is over.
        expect(h.rows(TABLE_NAME.WorkoutExercises)).toHaveLength(2);
        undo();
        expect(ownArchived()).toEqual([]);
        expect(rowIn('lats', ROW.id)).toBe('Тяга в СмитеТяга в Смите');
      });

      it('in the archive is only looked at, and «Вернуть в библиотеку» brings it back', () => {
        seed({
          [TABLE_NAME.Exercises]: [ROW],
          [TABLE_NAME.ArchivedExercises]: [
            makeArchivedExercise({ ...namedExerciseOf(ROW.id, true) }),
          ],
        });
        openOwn(ROW, makeExerciseSet());
        expect(find(EXERCISE_TEST_ID.Archived)).not.toBeNull();
        expect([find(Save), find(Archive), find(Delete)]).toEqual([null, null, null]);
        tap(EXERCISE_TEST_ID.Return);
        expect(ownArchived()).toEqual([]);
        expect(rowIn('lats', ROW.id)).toContain('Тяга в Смите');
      });

      it('is not deleted by a form that was opened before, and the next one offers the archive', () => {
        openOwn(ROW, makeExerciseSet());
        const before = stored();
        act(() => {
          seed({
            [TABLE_NAME.Workouts]: [PAST],
            [TABLE_NAME.WorkoutExercises]: [pastCard],
          });
        });
        tap(Delete);
        gesturesOn(() => document.body).tap(PART_TEST_ID.action(DeleteSheet));
        expect(stored()).toEqual(before);
        expect(toast()).toBe('toast.gestureFailed');
        expect(router.dismissTo).not.toHaveBeenCalled();
        m.unmount();
        m = mount(<StoredExercise id={ROW.id} />);
        expect([find(Delete), find(Archive) === null]).toEqual([null, false]);
      });

      it('offers the archive, and reports it, when the history could not be read', () => {
        registerHistory({
          countFinishedWorkouts: () => {
            throw new Error('disk');
          },
          getPastSets: () => [],
        });
        openOwn(ROW, makeExerciseSet());
        expect([find(Delete), find(Archive) === null]).toEqual([null, false]);
        expect(reportError).toHaveBeenCalledExactlyOnceWith(
          'history_read',
          expect.any(String),
          expect.any(Error),
        );
      });
    });

    describe('«История и прогресс»', () => {
      const { History } = EXERCISE_TEST_ID;
      /** What TalkBack says of it, the reason too; it takes no tap until its screen is there (step 13a). */
      const said = () => {
        expect(byTestId(History).getAttribute('aria-disabled')).toBe('true');
        return labelOf(byTestId(History));
      };
      const inWorkouts = (count: number, key: string, isOwn: boolean) =>
        makeHistory(Array.from({ length: count }, () => ({ cards: [{ key, isOwn, sets: [{}] }] })));

      it('says how many finished workouts a catalog exercise has, and in the archive too', () => {
        seed(inWorkouts(3, 'deadlift', false));
        openCatalog('deadlift');
        expect(said()).toBe('История и прогресс · 3 тренировки. Экран появится позже');
        m.unmount();
        seed({
          [TABLE_NAME.ArchivedExercises]: [makeArchivedExercise({ exerciseSlug: 'deadlift' })],
        });
        m = mount(<StoredExercise id="deadlift" />);
        expect(find(EXERCISE_TEST_ID.Archived)).not.toBeNull();
        expect(said()).toContain('3 тренировки');
      });

      it('says the same of an own one, whatever type it has now', () => {
        const ROW = makeExercise({ type: 'bodyweight' });
        seed({ [TABLE_NAME.Exercises]: [ROW] });
        seed(inWorkouts(1, ROW.id, true));
        openOwn(ROW, makeExerciseSet());
        expect(said()).toContain('История и прогресс · 1 тренировка.');
      });

      it('has no number and the reason without a finished workout; a new exercise has no such line', () => {
        openCatalog('squat');
        expect(said()).toBe('История и прогресс. Ещё не было тренировок с этим упражнением');
        m.unmount();
        openNew();
        expect(find(History)).toBeNull();
      });
    });

    it('without edits gets none, and its form opens to be looked at', () => {
      openCatalog('squat');
      tap(Archive);
      expect(edits()).toEqual({ rows: [], sets: [] });
      expect(toast()).toBe('toast.exerciseArchived Присед');
      m.unmount();
      m = mount(<StoredExercise id="squat" />);
      expect(find(EXERCISE_TEST_ID.Archived)).not.toBeNull();
      expect([find(Save), find(Archive)]).toEqual([null, null]);
    });
  });

  it('that is not in the catalog does not open', () => {
    openCatalog('flying');
    expect(find(EXERCISE_TEST_ID.Screen)).toBeNull();
    expect(reportError).not.toHaveBeenCalled();
  });
});

describe('the cross', () => {
  const CLOSE = PART_TEST_ID.back(EXERCISE_TEST_ID.Screen);

  it('goes back to where the form was opened, and saves nothing', () => {
    vi.mocked(router.canGoBack).mockReturnValue(true);
    openNew({ name: 'Жим' });
    expect(labelOf(byTestId(CLOSE))).toBe('Закрыть');
    tap(CLOSE);
    expect(router.back).toHaveBeenCalledOnce();
    expect(stored().exercises).toEqual([]);
  });

  it('leads to the library when there is nothing behind the form', () => {
    openNew();
    tap(CLOSE);
    expect(router.back).not.toHaveBeenCalled();
    expect(router.replace).toHaveBeenCalledWith('/(tabs)/library');
  });
});
