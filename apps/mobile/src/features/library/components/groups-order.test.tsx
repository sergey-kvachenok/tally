import {
  LIBRARY_TEST_ID,
  LIBRARY_TEST_ID_PREFIX,
  TAB,
  TABLE_NAME,
  tabScreenTestId,
} from '@tally/shared/model';
import {
  makeArchivedGroup,
  makeCatalog,
  makeExercise,
  makeOwnGroup,
  makeSettings,
  SQUAT,
  testUuid,
} from '@tally/shared/testing';
import { act } from 'react';
import { BackHandler } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ToastHost } from '@/components/toast-host';
import { PART_TEST_ID, TOAST_TEST_ID } from '@/components/ui';
import { registerDispatcher } from '@/lib/store/dispatcher-registry';
import { type AppHarness, startAppHarness } from '@/testing/app-harness';
import { layOut, measured } from '@/testing/layout';
import { mount, type Mounted } from '@/testing/render-harness';
import { gesturesOn } from '@/testing/screen-gestures';

import { chooseType, setQuery } from '../hooks/library-ui-store';
import { ArchiveScreen } from './archive-screen';
import { LibraryScreen } from './library-screen';

// The mode «Порядок» (requirements «4.1а»), over the real dispatcher and SQLite. A tile is 100 wide and 50
// high here, and three stand in a line.

const nav = vi.hoisted(() => ({
  tabs: new Set<() => void>(),
  /** Takes the screen from the front, as another tab does. */
  blurs: new Set<() => void>(),
}));
vi.mock('expo-router', async () => {
  const { useEffect } = await import('react');
  const addListener = (_event: string, listener: () => void) => {
    nav.tabs.add(listener);
    return () => nav.tabs.delete(listener);
  };
  const navigation = { getParent: () => ({ addListener }) };
  return {
    useNavigation: () => navigation,
    useFocusEffect: (effect: () => () => void) => {
      useEffect(() => {
        const leave = effect();
        nav.blurs.add(leave);
        return () => {
          nav.blurs.delete(leave);
          leave();
        };
      }, [effect]);
    },
    router: { push: vi.fn(), dismissTo: vi.fn() },
  };
});

const ids = vi.hoisted(() => ({ last: 0 }));
vi.mock('@/lib/store/new-uuid', async () => {
  const testing = await import('@tally/shared/testing');
  return { newUuid: () => testing.testUuid(600 + (ids.last += 1)) };
});

const { OpenOrder, OrderScreen, NewGroup, Search, Menu, group: tile } = LIBRARY_TEST_ID;
const MAIN = tabScreenTestId(TAB.Library);
const MORE = PART_TEST_ID.menu(MAIN);
const DONE = PART_TEST_ID.done(OrderScreen);
const MINE = makeOwnGroup({ id: testUuid(301), name: 'Мои базовые' });
const GONE = makeOwnGroup({ id: testUuid(302), name: 'Старая' });
const goneRow = makeArchivedGroup({ muscleGroup: null, ownGroupId: GONE.id });

let app: AppHarness;
let m: Mounted;
const sent = vi.fn();
const { find, byTestId, tap, tapTwice, typeIn, drag } = gesturesOn(() => document.body);
const all = (prefix: string) => [
  ...document.body.querySelectorAll<HTMLElement>(`[data-testid^="${prefix}"]`),
];
const names = () =>
  all(LIBRARY_TEST_ID_PREFIX.Group).map((element) => element.getAttribute('aria-label'));
const toast = () => find(TOAST_TEST_ID)?.textContent ?? null;
/** Where the tile of a group is drawn. */
const placeOf = (key: string) => byTestId(tile(key)).parentElement?.parentElement?.style.transform;

const show = (screen: React.JSX.Element) => {
  m = mount(
    <>
      {screen}
      <ToastHost />
    </>,
  );
};
const openMode = async () => {
  show(<LibraryScreen />);
  tap(MORE);
  tap(OpenOrder);
  await measured();
};
/** The first tile goes over the second one. */
const swapFirstTwo = () => {
  const finger = drag(tile('chest'));
  finger.by(110, 0);
  finger.up();
};

beforeEach(() => {
  ids.last = 0;
  sent.mockReset();
  app = startAppHarness(makeCatalog(1, SQUAT));
  app.seed({
    [TABLE_NAME.UserSettings]: [makeSettings()],
    [TABLE_NAME.OwnGroups]: [MINE, GONE],
    [TABLE_NAME.ArchivedGroups]: [goneRow],
  });
  app.hook.onEnqueued = sent;
  layOut((element) =>
    element.querySelectorAll(`[data-testid^="${LIBRARY_TEST_ID_PREFIX.Group}"]`).length === 1
      ? { width: 100, height: 50 }
      : { width: 300, height: 0 },
  );
});
afterEach(() => {
  m.unmount();
  setQuery('');
  chooseType(null);
  app.stop();
  vi.restoreAllMocks();
});

describe('the mode «Порядок»', () => {
  it('is the first of «⋯», and shows every live group by its name and nothing of the main screen', async () => {
    show(<LibraryScreen />);
    typeIn(Search, 'присед');
    tap(MORE);
    expect([...byTestId(Menu).children].map(({ textContent }) => textContent)).toEqual([
      'Порядок групп',
      'Архив1',
    ]);
    tap(OpenOrder);
    await measured();
    expect(byTestId(OrderScreen).textContent).toContain('ПорядокГотово');
    expect(byTestId(OrderScreen).textContent).toContain(
      'Перетащите плитки. Порядок сохранится на всех устройствах.',
    );
    expect(names()).toEqual([
      'Грудь',
      'Верх спины',
      'Широчайшие',
      'Плечи',
      'Бицепс',
      'Трицепс',
      'Предплечья',
      'Пресс',
      'Квадрицепс',
      'Бицепс бедра',
      'Ягодицы',
      'Икры',
      'Мои базовые',
    ]);
    expect(byTestId(tile('quads')).textContent).toBe('Квадрицепс');
    expect([find(MAIN), find(Search), find(NewGroup), find(MORE)]).toEqual([
      null,
      null,
      null,
      null,
    ]);
    expect(all(LIBRARY_TEST_ID_PREFIX.Type)).toEqual([]);
  });

  it('opens without the search and the type that were chosen, and leaves none', async () => {
    show(<LibraryScreen />);
    tap(LIBRARY_TEST_ID.type('weight_reps'));
    expect(names()).toEqual(['Квадрицепс, 1 упражнение']);
    tap(MORE);
    tap(OpenOrder);
    await measured();
    expect(names()).toHaveLength(13);
    tap(DONE);
    expect(names()).toHaveLength(13);
    expect((byTestId(Search) as HTMLInputElement).value).toBe('');
  });

  it('a drag is one command, saved at once; «Готово» shows the tiles in the new order', async () => {
    await openMode();
    swapFirstTwo();
    expect(sent).toHaveBeenCalledOnce();
    expect(app.rows(TABLE_NAME.GroupPlaces)).toMatchObject([
      { muscleGroup: 'upper_back', position: 0 },
      { muscleGroup: 'chest', position: 1 },
      // An own group without a row gets one.
      { ownGroupId: MINE.id, position: 12 },
      { ownGroupId: GONE.id, position: 13 },
    ]);
    expect(names().slice(0, 3)).toEqual(['Верх спины', 'Грудь', 'Широчайшие']);
    expect(toast()).toBeNull();
    tap(DONE);
    expect(toast()).toBe('Порядок сохранён');
    expect(names().slice(0, 3)).toEqual([
      'Верх спины, 0 упражнений',
      'Грудь, 0 упражнений',
      'Широчайшие, 0 упражнений',
    ]);
    expect(sent).toHaveBeenCalledOnce();
  });

  it('a tap, and a drag that was cancelled, save nothing', async () => {
    await openMode();
    drag(tile('chest')).up();
    tap(tile('chest'));
    const finger = drag(tile('chest'));
    finger.by(110, 0);
    finger.cancel();
    expect(sent).not.toHaveBeenCalled();
    expect(find(OrderScreen)).not.toBeNull();
    expect(names()[0]).toBe('Грудь');
  });

  it('renders the lifted tile only, and none while the finger moves', async () => {
    await openMode();
    m.reset();
    const finger = drag(tile('chest'));
    expect(m.renders.get('OrderTile')).toBe(1);
    m.reset();
    for (let move = 0; move < 30; move += 1) finger.by(10, 5);
    expect(m.renders.get('OrderTile')).toBeUndefined();
    finger.up();
    expect(m.renders.get('OrderTile')).toBe(1);
  });

  it('an order that could not be saved is said, and the tiles go back', async () => {
    await openMode();
    registerDispatcher(null, (gesture) => gesture());
    swapFirstTwo();
    expect(toast()).toBe('Не получилось, ничего не изменено');
    expect(placeOf('chest')).toBe('translateX(0px) translateY(0px)');
    expect(names()[0]).toBe('Грудь');
  });
});

describe('the end of the mode', () => {
  it('a fast second tap on «Готово» presses nothing that came under the finger', async () => {
    await openMode();
    tapTwice(DONE);
    tap(MORE);
    expect(find(Menu)).toBeNull();
    expect(find(MAIN)).not.toBeNull();
  });

  it('the system’s back is «Готово»', async () => {
    const pressed: Parameters<typeof BackHandler.addEventListener>[1][] = [];
    vi.spyOn(BackHandler, 'addEventListener').mockImplementation((_event, handler) => {
      pressed.push(handler);
      return { remove: () => undefined };
    });
    await openMode();
    act(() => {
      expect(pressed.at(-1)?.(new Event('back') as never)).toBe(true);
    });
    expect(toast()).toBe('Порядок сохранён');
    expect(find(MAIN)).not.toBeNull();
  });

  it.each([
    ['a tap on a tab', nav.tabs],
    ['another screen in front', nav.blurs],
  ])('%s ends it without a message; what was dragged is saved', async (_name, listeners) => {
    await openMode();
    swapFirstTwo();
    const finger = drag(tile('lats'));
    finger.by(-110, 0);
    act(() => {
      for (const listener of [...listeners]) listener();
    });
    expect([find(OrderScreen), toast()]).toEqual([null, null]);
    expect(find(MAIN)).not.toBeNull();
    expect(names().slice(0, 3)).toEqual([
      'Верх спины, 0 упражнений',
      'Грудь, 0 упражнений',
      'Широчайшие, 0 упражнений',
    ]);
    expect(sent).toHaveBeenCalledOnce();
  });
});

describe('the new order', () => {
  it('is that of a search and of the archive too', async () => {
    const bench = (n: number, muscleGroup: 'chest' | 'upper_back') =>
      makeExercise({ id: testUuid(400 + n), name: `Жим ${n}`, muscleGroup });
    app.seed({ [TABLE_NAME.Exercises]: [bench(1, 'chest'), bench(2, 'upper_back')] });
    await openMode();
    swapFirstTwo();
    tap(DONE);
    typeIn(Search, 'жим');
    const rows = () =>
      all(LIBRARY_TEST_ID_PREFIX.Exercise).map((row) => row.getAttribute('aria-label'));
    expect(rows()).toEqual(['Жим 2, Вес', 'Жим 1, Вес']);
    m.unmount();
    app.seed({
      [TABLE_NAME.ArchivedGroups]: [
        goneRow,
        makeArchivedGroup({ id: testUuid(411), muscleGroup: 'chest', ownGroupId: null }),
        makeArchivedGroup({ id: testUuid(412), muscleGroup: 'upper_back', ownGroupId: null }),
      ],
    });
    show(<ArchiveScreen />);
    expect(
      all(LIBRARY_TEST_ID_PREFIX.ArchivedGroup).map(({ textContent }) =>
        textContent.replace(/\d.*/, ''),
      ),
    ).toEqual(['Верх спины', 'Грудь', 'СтСтарая']);
  });
});
