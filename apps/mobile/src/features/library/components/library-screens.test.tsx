import {
  LIBRARY_TEST_ID,
  LIBRARY_TEST_ID_PREFIX,
  type Locale,
  MUSCLE_GROUP,
} from '@tally/shared/model';
import {
  fixedClock,
  JUMP_ROPE,
  makeCatalog,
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
import { attachRenderSink } from '@/lib/perf/render-probe';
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

import { chooseType } from '../hooks/library-ui-store';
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
    router: { back: vi.fn(), push: vi.fn() },
  };
});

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
  focus.isHere = true;
  appStore.setState(INITIAL_APP_STATE);
  shownCatalogStore.setState({ catalog: null });
  vi.mocked(router.push).mockReset();
  vi.mocked(router.back).mockReset();
});

const find = (id: string) => m.container.querySelector<HTMLElement>(`[data-testid="${id}"]`);
const byTestId = (id: string): HTMLElement => {
  const element = find(id);
  if (element === null) throw new Error(`no ${id}`);
  return element;
};
/** What stands on the screen under a testID of `prefix`, in order. */
const all = (prefix: string) => [
  ...m.container.querySelectorAll<HTMLElement>(`[data-testid^="${prefix}"]`),
];
const tap = (id: string) => {
  act(() => {
    byTestId(id).dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
};
const type = (text: string) => {
  const input = byTestId(LIBRARY_TEST_ID.Search) as HTMLInputElement;
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, text);
    input.dispatchEvent(new window.Event('input', { bubbles: true }));
  });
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
    m = mount(<GroupScreen group={group} />);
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

  it('goes back by the arrow', () => {
    open('chest');
    const back = PART_TEST_ID.back(LIBRARY_TEST_ID.GroupScreen);
    expect(byTestId(back).getAttribute('aria-label')).toBe('Назад');
    tap(back);
    expect(router.back).toHaveBeenCalledOnce();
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
    show(makeCatalog(1, SQUAT, PLANK), makeCatalog(2, SQUAT, JUMP_ROPE));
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
    m = mount(<GroupScreen group={MUSCLE_GROUP.Core} />);
    expect(labels(ROW)).toEqual(['Планка, Время', 'Присед, Вес']);
    const rendered: string[] = [];
    const detach = attachRenderSink((probe) => rendered.push(probe));
    await act(async () => {
      sync.resume();
      timers.advance(0);
      await vi.waitFor(() => {
        expect(server.reads()).toHaveLength(1);
      });
      await settle();
    });
    detach();
    expect(labels(ROW)).toEqual(['Планка на прямых руках, Время', 'Присед, Вес']);
    expect(rendered).toEqual(['ExerciseRow']);
    sync.pause();
  });
});
