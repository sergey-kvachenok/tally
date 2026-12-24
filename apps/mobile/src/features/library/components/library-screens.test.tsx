import {
  type Exercise,
  type ExerciseEdits,
  LIBRARY_TEST_ID,
  LIBRARY_TEST_ID_PREFIX,
  type Locale,
  MUSCLE_GROUP,
  TAB,
  tabScreenTestId,
} from '@tally/shared/model';
import {
  fixedClock,
  JUMP_ROPE,
  makeCatalog,
  makeArchivedExercise,
  makeExercise,
  makeExerciseEdits,
  makeSettings,
  PLANK,
  SQUAT,
  TEST_ID,
  testUuid,
} from '@tally/shared/testing';
import { router } from 'expo-router';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PART_TEST_ID } from '@/components/ui';
import { readCatalog, type ShippedCatalog, storeShippedCatalog } from '@/lib/db/catalog-store';
import { SHIPPED_CATALOG } from '@/lib/db/shipped-catalog';
import { SYNC_META_KEY, writeSyncMeta } from '@/lib/db/sync-meta';
import { openMigratedNodeDb } from '@/lib/db/testing/node-local-db';
import { createRuntime } from '@/lib/runtime/create-runtime';
import { INITIAL_APP_STATE } from '@/lib/store/app-state';
import { appStore } from '@/lib/store/app-store';
import { showCatalog, shownCatalogStore } from '@/lib/store/shown-catalog-store';
import { toastStore } from '@/lib/store/toast-store';
import {
  controlledFetch,
  jsonResponse,
  memoryStorage,
  persistedSession,
  rowsResponse,
  testServerClient,
} from '@/lib/sync/testing/controlled-server';
import { manualTimers, settle } from '@/lib/sync/testing/manual-timers';
import { mount, type Mounted } from '@/testing/render-harness';
import { gesturesOn } from '@/testing/screen-gestures';

import { chooseType, markExercise, setQuery, unmarkExercise } from '../hooks/library-ui-store';
import { GroupScreen } from './group-screen';
import { LibraryScreen } from './library-screen';

// The library's screens over the catalog as SQLite gives it (requirements 4.1–4.4, 8 «Язык»). Counts
// and names are written by hand from supabase/seed/catalog.json, version 2.

let m: Mounted;

/** Whether the mounted screen is the one in front. */
const focus = vi.hoisted(() => ({ isHere: true }));
vi.mock('expo-router', async () => {
  const { useEffect } = await import('react');
  return {
    useFocusEffect: (effect: () => () => void) => {
      useEffect(() => (focus.isHere ? effect() : undefined), [effect]);
    },
    router: { dismissTo: vi.fn(), push: vi.fn() },
  };
});

vi.mock('@/lib/store/new-uuid', () => ({ newUuid: () => testUuid(600) }));

const setLocale = (locale: Locale) => {
  act(() => {
    appStore.setState({ settings: makeSettings({ locale }) });
  });
};
/** The catalog of a first start without a network. */
const show = (...shipped: readonly ShippedCatalog[]) => {
  const db = openMigratedNodeDb();
  for (const copy of shipped) storeShippedCatalog(db, copy);
  act(() => {
    showCatalog(shownCatalogStore, readCatalog(db));
  });
};

beforeEach(() => {
  setLocale('ru');
  show(SHIPPED_CATALOG);
});

afterEach(() => {
  m.unmount();
  chooseType(null);
  setQuery('');
  unmarkExercise();
  focus.isHere = true;
  appStore.setState(INITIAL_APP_STATE);
  shownCatalogStore.setState({ catalog: null });
  vi.mocked(router.push).mockReset();
  vi.mocked(router.dismissTo).mockReset();
});

const { find, byTestId, tap, typeIn } = gesturesOn(() => m.container);
/** What stands on the screen under a testID of `prefix`, in order. */
const all = (prefix: string) => [
  ...m.container.querySelectorAll<HTMLElement>(`[data-testid^="${prefix}"]`),
];
const type = (text: string) => {
  typeIn(LIBRARY_TEST_ID.Search, text);
};
const { Group: TILE, Exercise: ROW, Type: TYPE } = LIBRARY_TEST_ID_PREFIX;
const labels = (prefix: string) => all(prefix).map((element) => element.getAttribute('aria-label'));
const chosen = () =>
  all(TYPE)
    .filter((element) => element.getAttribute('aria-selected') === 'true')
    .map((element) => element.textContent);

describe('the main screen', () => {
  beforeEach(() => {
    m = mount(<LibraryScreen />);
  });

  it('shows the search, the five types with «Все» chosen, and twelve tiles that say their count', () => {
    expect(byTestId(LIBRARY_TEST_ID.Search).getAttribute('placeholder')).toBe('Найти упражнение');
    expect(all(TYPE).map(({ textContent }) => textContent)).toEqual([
      'Все',
      'Вес',
      'Свой вес',
      'Время',
      'Кардио',
    ]);
    expect(chosen()).toEqual(['Все']);
    expect(labels(TILE)).toHaveLength(12);
    expect(labels(TILE).slice(0, 3)).toEqual([
      'Грудь, 15 упражнений',
      'Верх спины, 10 упражнений',
      'Широчайшие, 9 упражнений',
    ]);
    expect(byTestId(LIBRARY_TEST_ID.group('quads')).textContent).toBe('Квадрицепс24');
  });

  it('counts the chosen type only, hides the tiles without it, and shows all after a second tap', () => {
    tap(LIBRARY_TEST_ID.type('time'));
    expect(chosen()).toEqual(['Время']);
    expect(labels(TILE)).toEqual([
      'Плечи, 1 упражнение',
      'Предплечья, 2 упражнения',
      'Пресс, 5 упражнений',
      'Квадрицепс, 2 упражнения',
    ]);
    tap(LIBRARY_TEST_ID.type('time'));
    expect(chosen()).toEqual(['Все']);
    expect(labels(TILE)).toHaveLength(12);
  });

  it('for «Кардио» lists the exercises instead of tiles', () => {
    tap(LIBRARY_TEST_ID.type('cardio'));
    expect(all(TILE)).toEqual([]);
    expect(labels(ROW)[0]).toBe('Бег, Кардио');
    expect(labels(ROW)).toHaveLength(9);
  });

  it('a search goes through every type, without the row of types, and says a matched synonym', () => {
    tap(LIBRARY_TEST_ID.type('cardio'));
    type('брус отж');
    expect(labels(ROW)).toEqual(['Отжимания на брусьях, Свой вес']);
    expect(all(TYPE)).toEqual([]);
    type('частичная');
    expect(labels(ROW)).toEqual(['Тяга с плинтов, частичная становая, Вес']);
    expect(all(ROW)[0]?.textContent).toBe('Тяга с плинтовчастичная становая');
  });

  it('says when nothing is found; the cross clears the text and brings back what was there', () => {
    const cross = PART_TEST_ID.clear(LIBRARY_TEST_ID.Search);
    expect(find(cross)).toBeNull();
    tap(LIBRARY_TEST_ID.type('bodyweight'));
    type('йога');
    expect(byTestId(LIBRARY_TEST_ID.NothingFound).textContent).toBe(
      'Ничего не нашли. Попробуйте другое название.',
    );
    expect(byTestId(cross).getAttribute('aria-label')).toBe('Очистить');
    tap(cross);
    expect((byTestId(LIBRARY_TEST_ID.Search) as HTMLInputElement).value).toBe('');
    expect(document.activeElement).toBe(byTestId(LIBRARY_TEST_ID.Search));
    expect(chosen()).toEqual(['Свой вес']);
    expect(labels(TILE)[0]).toBe('Грудь, 4 упражнения');
  });

  it('a tile opens its group', () => {
    tap(LIBRARY_TEST_ID.group('upper_back'));
    expect(router.push).toHaveBeenCalledWith('/(tabs)/library/upper_back');
  });

  it('changes every name with the language of the settings, at once', () => {
    type('squat');
    expect(all(ROW)).toEqual([]);
    setLocale('en');
    expect(labels(ROW)).toContain('Barbell back squat, Weight');
    type('');
    expect(labels(TILE)[0]).toBe('Chest, 15 exercises');
    setLocale('pl');
    expect(labels(TILE)[6]).toBe('Przedramiona, 4 ćwiczenia');
    tap(LIBRARY_TEST_ID.type('cardio'));
    expect(labels(ROW)[0]).toBe('Bieganie, Cardio');
  });
});

describe('a group', () => {
  const open = (group: Parameters<typeof LIBRARY_TEST_ID.group>[0]) => {
    m = mount(<GroupScreen groupKey={group} />);
  };

  it('shows its name, how many exercises, its types and its exercises by name', () => {
    open('forearms');
    const text = byTestId(LIBRARY_TEST_ID.GroupScreen).textContent;
    expect(text).toContain('Предплечья4 упражнения');
    expect(all(TYPE).map(({ textContent }) => textContent)).toEqual(['Все', 'Вес', 'Время']);
    expect(all(ROW)).toHaveLength(4);
  });

  it('keeps the type chosen on the main screen, and counts what it lists', () => {
    chooseType('time');
    open('core');
    expect(chosen()).toEqual(['Время']);
    expect(m.container.textContent).toContain('5 упражнений');
    expect(all(ROW)).toHaveLength(5);
  });

  it('has no row of types when all its exercises are of one', () => {
    chooseType('weight_reps');
    open('calves');
    expect(all(TYPE)).toEqual([]);
    expect(all(ROW)).toHaveLength(4);
  });

  /** The type the main screen shows when the user is back on it. */
  const chosenOnMain = () => {
    m.unmount();
    m = mount(<LibraryScreen />);
    return chosen();
  };

  it('without the chosen type shows all, and «Все» is chosen on the main screen too', () => {
    chooseType('time');
    open('chest');
    expect(chosen()).toEqual(['Все']);
    expect(m.container.textContent).toContain('15 упражнений');
    expect(chosenOnMain()).toEqual(['Все']);
  });

  it('that loses its last exercise of the chosen type shows the others and «Все»', () => {
    const plank = { ...PLANK, muscleGroup: SQUAT.muscleGroup };
    show(makeCatalog(1, SQUAT, plank));
    chooseType('time');
    open('quads');
    expect(labels(ROW)).toEqual(['Планка, Время']);
    show(makeCatalog(2, SQUAT));
    expect(labels(ROW)).toEqual(['Присед, Вес']);
    expect(chosenOnMain()).toEqual(['Все']);
  });

  it('that becomes empty says so and leaves no type chosen', () => {
    show(makeCatalog(1, SQUAT, PLANK));
    chooseType('time');
    open('core');
    show(makeCatalog(2, SQUAT));
    expect(m.container.textContent).toContain('0 упражнений');
    expect(all(ROW)).toEqual([]);
    expect(chosenOnMain()).toEqual(['Все']);
  });

  it('that is not in front leaves the choice alone', () => {
    focus.isHere = false;
    chooseType('time');
    open('chest');
    expect(chosenOnMain()).toEqual(['Время']);
  });

  it('goes back to the main screen by the arrow', () => {
    open('chest');
    const back = PART_TEST_ID.back(LIBRARY_TEST_ID.GroupScreen);
    expect(byTestId(back).getAttribute('aria-label')).toBe('Назад');
    tap(back);
    expect(vi.mocked(router.dismissTo).mock.calls).toEqual([['/(tabs)/library']]);
  });
});

/** The user's own exercises, as the store has them. */
const own = (...exercises: readonly Exercise[]) => {
  act(() => {
    appStore.setState({ exercises: Object.fromEntries(exercises.map((row) => [row.id, row])) });
  });
};
const INCLINE = makeExercise({
  id: testUuid(701),
  name: 'Жим на скамье Гаммер',
  muscleGroup: 'chest',
});
const HANG = makeExercise({
  id: testUuid(702),
  name: 'Вис на полотенце',
  type: 'time',
  muscleGroup: null,
});

const RUN = makeExercise({
  id: testUuid(703),
  name: 'Бег в парке',
  type: 'cardio',
  recordsTime: true,
});

// Requirements 4.1–4.6: the user's own exercises are in the library like those of the catalog.
describe('own exercises', () => {
  it('are counted, listed by name among the others and add their type to a group', () => {
    const pushUp = {
      name: 'Отжимания на запястьях',
      type: 'bodyweight',
      muscleGroup: 'forearms',
    } as const;
    own({ ...HANG, muscleGroup: 'forearms' }, { ...INCLINE, ...pushUp });
    m = mount(<LibraryScreen />);
    expect(byTestId(LIBRARY_TEST_ID.group('forearms')).textContent).toBe('Предплечья6');
    m.unmount();
    m = mount(<GroupScreen groupKey="forearms" />);
    expect(labels(ROW)).toEqual([
      'Вис на перекладине, Время',
      'Вис на полотенце, Время',
      'Обратные сгибания, Вес',
      'Отжимания на запястьях, Свой вес',
      'Прогулка фермера, Время',
      'Сгибания запястий, Вес',
    ]);
    expect(all(TYPE).map(({ textContent }) => textContent)).toEqual([
      'Все',
      'Вес',
      'Свой вес',
      'Время',
    ]);
  });

  it('are found by a search, one without a group after the groups', () => {
    own(INCLINE, HANG);
    m = mount(<LibraryScreen />);
    type('гаммер');
    expect(labels(ROW)).toEqual(['Жим на скамье Гаммер, Вес']);
    type('вис на');
    expect(labels(ROW).at(-1)).toBe('Вис на полотенце, Время');
    expect(m.container.textContent).toContain('Без группы');
  });

  it('without a group have a line under the tiles, of the chosen type only, and a list of their own', () => {
    m = mount(<LibraryScreen />);
    expect(find(LIBRARY_TEST_ID.WithoutGroup)).toBeNull();
    own(INCLINE, HANG);
    expect(byTestId(LIBRARY_TEST_ID.WithoutGroup).textContent).toBe('1 упражнение без группы');
    expect(labels(TILE)).toHaveLength(12);
    tap(LIBRARY_TEST_ID.type('weight_reps'));
    expect(find(LIBRARY_TEST_ID.WithoutGroup)).toBeNull();
    tap(LIBRARY_TEST_ID.type('time'));
    tap(LIBRARY_TEST_ID.WithoutGroup);
    expect(router.push).toHaveBeenCalledWith('/(tabs)/library/none');
    own(INCLINE, { ...HANG, muscleGroup: 'forearms' });
    expect(find(LIBRARY_TEST_ID.WithoutGroup)).toBeNull();
    own(INCLINE, HANG);
    m.unmount();
    m = mount(<GroupScreen groupKey="none" />);
    expect(byTestId(LIBRARY_TEST_ID.GroupScreen).textContent).toContain('Без группы1 упражнение');
    expect(labels(ROW)).toEqual(['Вис на полотенце, Время']);
  });

  it('of cardio stand in its list, in its type and in the search, never without a group', () => {
    own(RUN);
    m = mount(<LibraryScreen />);
    expect(find(LIBRARY_TEST_ID.WithoutGroup)).toBeNull();
    tap(LIBRARY_TEST_ID.type('cardio'));
    expect(labels(ROW)).toContain('Бег в парке, Кардио');
    expect(find(LIBRARY_TEST_ID.WithoutGroup)).toBeNull();
    type('в парке');
    expect(labels(ROW)).toEqual(['Бег в парке, Кардио']);
    m.unmount();
    act(() => {
      markExercise(RUN.id);
    });
    m = mount(<GroupScreen groupKey="cardio" />);
    const screen = byTestId(LIBRARY_TEST_ID.GroupScreen);
    expect(screen.textContent).toContain('Кардио');
    expect(all(TYPE)).toEqual([]);
    // The row and the mark over it.
    expect(byTestId(LIBRARY_TEST_ID.exercise(RUN.id)).textContent).toBe('Бег в паркеБег в парке');
    tap(LIBRARY_TEST_ID.exercise(RUN.id));
    expect(router.push).toHaveBeenLastCalledWith(`/exercise/${RUN.id}`);
  });

  it('open their form by a tap, and so does an exercise of the catalog', () => {
    own(INCLINE);
    m = mount(<GroupScreen groupKey="chest" />);
    tap(LIBRARY_TEST_ID.exercise(INCLINE.id));
    expect(router.push).toHaveBeenCalledWith(`/exercise/${INCLINE.id}`);
    tap(LIBRARY_TEST_ID.exercise('barbell-bench-press'));
    expect(router.push).toHaveBeenLastCalledWith('/exercise/barbell-bench-press');
  });

  it('a new one renders no row that was there', () => {
    own(INCLINE);
    m = mount(<GroupScreen groupKey="none" />);
    own(INCLINE, HANG);
    m.reset();
    own(INCLINE, HANG, { ...HANG, id: testUuid(703), name: 'Планка на кольцах' });
    // The one that was last gets a line under it.
    expect(Object.fromEntries(m.renders)).toEqual({ ExerciseRow: 2 });
    m.reset();
    own(INCLINE, HANG, { ...HANG, id: testUuid(703), name: 'Планка на кольцах' });
    expect(Object.fromEntries(m.renders)).toEqual({});
  });
});

// Requirements 2.3, 4.3: the library shows a catalog exercise as the user has it.
describe('an edited exercise of the catalog', () => {
  const edit = (...rows: readonly Partial<ExerciseEdits>[]) => {
    const edits = rows.map((row, n) =>
      makeExerciseEdits({ id: testUuid(800 + n), exerciseSlug: 'plank', ...row }),
    );
    act(() => {
      appStore.setState({ exerciseEdits: Object.fromEntries(edits.map((row) => [row.id, row])) });
    });
  };
  const PLANK_ROW = LIBRARY_TEST_ID.exercise('plank');

  it('stands where its group and its type say, in the counts too', () => {
    m = mount(<LibraryScreen />);
    const countOf = (group: 'core' | 'chest') =>
      Number(/\d+$/.exec(byTestId(LIBRARY_TEST_ID.group(group)).textContent)?.[0]);
    const [core, chest] = [countOf('core'), countOf('chest')];
    edit({ muscleGroup: 'chest', changesGroup: true, type: 'bodyweight' });
    expect([countOf('core'), countOf('chest')]).toEqual([core - 1, chest + 1]);
    edit({ changesGroup: true });
    expect(byTestId(LIBRARY_TEST_ID.WithoutGroup).textContent).toBe('1 упражнение без группы');
    m.unmount();
    edit({ type: 'cardio', changesCardioFields: true, recordsTime: true });
    m = mount(<GroupScreen groupKey="cardio" />);
    expect(byTestId(PLANK_ROW).getAttribute('aria-label')).toBe('Планка, Кардио');
  });

  it('stands in the alphabet by its new name, and is found by it and by the catalog’s, which is shown', () => {
    edit({ name: 'Ёлочка' });
    m = mount(<GroupScreen groupKey="core" />);
    const names = labels(ROW);
    expect(names).toContain('Ёлочка, Время');
    expect(names.indexOf('Ёлочка, Время')).toBeLessThan(
      names.indexOf('Подъём ног в висе, Свой вес'),
    );
    m.unmount();
    m = mount(<LibraryScreen />);
    type('елочка');
    expect(labels(ROW)).toEqual(['Ёлочка, Время']);
    type('планка');
    expect(labels(ROW)).toEqual(['Боковая планка, Время', 'Ёлочка, Планка, Время']);
    // By a synonym of the catalog as before.
    type('на локтях');
    expect(labels(ROW)).toEqual(['Ёлочка, планка на локтях, Время']);
    type('');
    setLocale('en');
    type('plank');
    expect(labels(ROW)).toContain('Ёлочка, Plank, Time');
  });

  it('renders no other row, and none when the row shows the same', () => {
    m = mount(<GroupScreen groupKey="core" />);
    m.reset();
    edit({ restSec: 60 });
    expect(Object.fromEntries(m.renders)).toEqual({});
    edit({ restSec: 60, type: 'bodyweight' });
    expect(Object.fromEntries(m.renders)).toEqual({ ExerciseRow: 1 });
  });
});

// Requirements 4.9: an exercise in the archive is nowhere in the library.
describe('an exercise of the catalog in the archive', () => {
  const archive = (...slugs: readonly string[]) => {
    const rows = slugs.map((exerciseSlug, n) =>
      makeArchivedExercise({ id: testUuid(850 + n), exerciseSlug }),
    );
    act(() => {
      appStore.setState({
        archivedExercises: Object.fromEntries(rows.map((row) => [row.id, row])),
      });
    });
  };

  it('is in no count, list and search; the others stay, and it comes back', () => {
    m = mount(<LibraryScreen />);
    const core = () => byTestId(LIBRARY_TEST_ID.group('core')).textContent;
    const count = Number(/\d+$/.exec(core())?.[0]);
    archive('plank');
    expect(core()).toBe(`Пресс${String(count - 1)}`);
    type('планка');
    expect(labels(ROW)).toEqual(['Боковая планка, Время']);
    m.unmount();
    m = mount(<GroupScreen groupKey="core" />);
    expect(labels(ROW)).not.toContain('Планка, Время');
    m.reset();
    archive();
    expect(labels(ROW)).toContain('Планка, Время');
    // Only the one that is back is new.
    expect(Object.fromEntries(m.renders)).toEqual({ ExerciseRow: 1 });
  });

  it('that was the last of its type takes the type away', () => {
    show(makeCatalog(1, SQUAT, JUMP_ROPE));
    m = mount(<LibraryScreen />);
    tap(LIBRARY_TEST_ID.type('cardio'));
    expect(labels(ROW)).toHaveLength(1);
    archive('jump-rope');
    expect(labels(ROW)).toEqual([]);
  });
});

describe('the ways to the form', () => {
  const action = (screen: string) => PART_TEST_ID.action(screen);

  it('«+» on the main screen opens an empty name, even with a search text', () => {
    m = mount(<LibraryScreen />);
    type('йога');
    const plus = action(tabScreenTestId(TAB.Library));
    expect(byTestId(plus).getAttribute('aria-label')).toBe('Создать упражнение');
    tap(plus);
    expect(router.push).toHaveBeenCalledWith('/exercise/new');
  });

  it('«+» in a group opens the form with that group; in the list without one and of cardio, with none', () => {
    m = mount(<GroupScreen groupKey="upper_back" />);
    tap(action(LIBRARY_TEST_ID.GroupScreen));
    expect(router.push).toHaveBeenLastCalledWith('/exercise/new?group=upper_back');
    m.unmount();
    for (const group of ['none', 'cardio'] as const) {
      vi.mocked(router.push).mockReset();
      m = mount(<GroupScreen groupKey={group} />);
      tap(action(LIBRARY_TEST_ID.GroupScreen));
      expect(router.push).toHaveBeenLastCalledWith('/exercise/new');
      m.unmount();
    }
    m = mount(<GroupScreen groupKey="cardio" />);
  });

  it('«Создать «…»» takes the typed text, under what is found and when nothing is', () => {
    m = mount(<LibraryScreen />);
    expect(find(LIBRARY_TEST_ID.Create)).toBeNull();
    type('  жим 50% & «2» ');
    expect(find(LIBRARY_TEST_ID.NothingFound)).not.toBeNull();
    expect(byTestId(LIBRARY_TEST_ID.Create).textContent).toBe('Создать «жим 50% & «2»»');
    tap(LIBRARY_TEST_ID.Create);
    const [href] = vi.mocked(router.push).mock.lastCall ?? [];
    expect(new URL(href as string, 'http://x').searchParams.get('name')).toBe('жим 50% & «2»');
    type('присед');
    expect(all(ROW).length).toBeGreaterThan(0);
    expect(byTestId(LIBRARY_TEST_ID.Create).textContent).toBe('Создать «присед»');
  });
});

describe('an exercise saved just now', () => {
  it('is marked in its list, with no type chosen and no search left', () => {
    chooseType('cardio');
    setQuery('йога');
    own(HANG);
    act(() => {
      markExercise(HANG.id);
    });
    m = mount(<GroupScreen groupKey="none" />);
    // The row and the mark over it.
    expect(byTestId(LIBRARY_TEST_ID.exercise(HANG.id)).textContent).toBe(
      'Вис на полотенцеВис на полотенце',
    );
    m.unmount();
    m = mount(<GroupScreen groupKey="none" />);
    expect(byTestId(LIBRARY_TEST_ID.exercise(HANG.id)).textContent).toBe('Вис на полотенце');
    m.unmount();
    m = mount(<LibraryScreen />);
    expect(chosen()).toEqual(['Все']);
    expect((byTestId(LIBRARY_TEST_ID.Search) as HTMLInputElement).value).toBe('');
  });
});

describe('a saved exercise far down its list', () => {
  // Where it is scrolled to: into-sight.test.ts. A row can only be measured once it is there.
  it('is there at once, though a long list mounts its rows part by part', () => {
    const last = makeExercise({ name: 'Яя последнее', muscleGroup: 'quads' });
    own(last);
    m = mount(<GroupScreen groupKey="quads" />);
    expect(find(LIBRARY_TEST_ID.exercise(last.id))).toBeNull();
    m.unmount();
    markExercise(last.id);
    m = mount(<GroupScreen groupKey="quads" />);
    expect(find(LIBRARY_TEST_ID.exercise(last.id))).not.toBeNull();
  });
});

describe('the catalog behind the screens', () => {
  it('nothing is shown before it is read, and it comes without a tap', () => {
    shownCatalogStore.setState({ catalog: null });
    m = mount(<LibraryScreen />);
    expect(all(TILE)).toEqual([]);
    show(SHIPPED_CATALOG);
    expect(all(TILE)).toHaveLength(12);
  });

  it('a retired exercise is neither counted, listed nor found', () => {
    show(
      makeCatalog(1, SQUAT, PLANK),
      makeCatalog(2, SQUAT, { ...PLANK, isRetired: true }, JUMP_ROPE),
    );
    m = mount(<LibraryScreen />);
    expect(byTestId(LIBRARY_TEST_ID.group('core')).textContent).toBe('Пресс0');
    type('планка');
    expect(find(LIBRARY_TEST_ID.NothingFound)).not.toBeNull();
  });

  it('a change the server sends reaches an open screen; the row it does not change renders no more', async () => {
    const db = openMigratedNodeDb();
    writeSyncMeta(db, SYNC_META_KEY.UserId, TEST_ID.User);
    const storage = memoryStorage();
    storage.setSession(persistedSession(TEST_ID.User));
    const name = (locale: string, text: string) => ({ exercise_slug: 'plank', locale, name: text });
    const server = controlledFetch(({ read }) =>
      read === undefined
        ? jsonResponse(200, { open: true })
        : rowsResponse([
            {
              slug: 'plank',
              type: 'time',
              equipment: null,
              muscle_group: 'core',
              records_distance: false,
              records_time: false,
              records_reps: false,
              is_retired: false,
              catalog_version: 2,
              catalog_exercise_names: [
                name('ru', 'Планка на прямых руках'),
                name('en', 'High plank'),
                name('pl', 'Deska wysoka'),
              ],
              catalog_exercise_synonyms: [],
            },
          ]),
    );
    const timers = manualTimers();
    let ids = 500;
    const { sync } = createRuntime({
      db,
      store: appStore,
      toasts: toastStore,
      shownCatalog: shownCatalogStore,
      client: testServerClient(storage, server.fetch, timers),
      deviceId: TEST_ID.Device,
      locale: 'ru',
      shippedCatalog: makeCatalog(1, PLANK, { ...SQUAT, muscleGroup: PLANK.muscleGroup }),
      clock: fixedClock(),
      newId: () => testUuid((ids += 1)),
      timers,
      report: (kind) => {
        throw new Error(kind);
      },
      nameUser: () => undefined,
      isActive: () => true,
    });
    m = mount(<GroupScreen groupKey={MUSCLE_GROUP.Core} />);
    expect(labels(ROW)).toEqual(['Планка, Время', 'Присед, Вес']);
    m.reset();
    await act(async () => {
      sync.resume();
      timers.advance(0);
      await vi.waitFor(() => {
        expect(server.reads()).toHaveLength(1);
      });
      await settle();
    });
    expect(labels(ROW)).toEqual(['Планка на прямых руках, Время', 'Присед, Вес']);
    expect(Object.fromEntries(m.renders)).toEqual({ ExerciseRow: 1 });
    sync.pause();
  });
});
