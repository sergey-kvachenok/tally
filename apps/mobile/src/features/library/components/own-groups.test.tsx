import {
  GROUP_NAME_MAX_LENGTH,
  LIBRARY_TEST_ID,
  LIBRARY_TEST_ID_PREFIX,
  TABLE_NAME,
} from '@tally/shared/model';
import {
  makeArchivedGroup,
  makeCatalog,
  makeExercise,
  makeGroupPlace,
  makeOwnGroup,
  makeSettings,
  SQUAT,
  testUuid,
} from '@tally/shared/testing';
import { router } from 'expo-router';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ToastHost } from '@/components/toast-host';
import { PART_TEST_ID, TOAST_TEST_ID } from '@/components/ui';
import { gesturesOn } from '@/testing/screen-gestures';
import { type AppHarness, startAppHarness } from '@/testing/app-harness';
import { mount, type Mounted } from '@/testing/render-harness';

import { chooseType, setQuery } from '../hooks/library-ui-store';
import { LibraryScreen } from './library-screen';

// The user's own groups on the main screen and their sheet (requirements 4.1, 4.3, 4.8), over the real
// dispatcher and SQLite.

const ids = vi.hoisted(() => ({ last: 0 }));
vi.mock('@/lib/store/new-uuid', async () => {
  const testing = await import('@tally/shared/testing');
  return { newUuid: () => testing.testUuid(600 + (ids.last += 1)) };
});

const { NewGroup, GroupSheet, GroupName } = LIBRARY_TEST_ID;
const CREATE = PART_TEST_ID.action(GroupSheet);

let app: AppHarness;
let m: Mounted;
// A sheet is a window of its own, outside the screen.
const { find, byTestId, tap, tapTwice, typeIn } = gesturesOn(() => document.body);
const tiles = () =>
  [...document.body.querySelectorAll(`[data-testid^="${LIBRARY_TEST_ID_PREFIX.Group}"]`)].map(
    (tile) => tile.getAttribute('aria-label'),
  );
const isInactive = () => byTestId(CREATE).hasAttribute('disabled');
const pressEnter = (id: string) => {
  act(() => {
    byTestId(id).dispatchEvent(
      new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }),
    );
  });
};

const MINE = makeOwnGroup({ id: testUuid(301), name: 'Мои базовые' });
const place = (ownGroupId: string, position: number) =>
  makeGroupPlace({ id: testUuid(310 + position), muscleGroup: null, ownGroupId, position });

beforeEach(() => {
  ids.last = 0;
  app = startAppHarness(makeCatalog(1, SQUAT));
  app.seed({ [TABLE_NAME.UserSettings]: [makeSettings()] });
});

afterEach(() => {
  m.unmount();
  setQuery('');
  chooseType(null);
  app.stop();
  vi.mocked(router.push).mockReset();
});

const openMain = () => {
  m = mount(
    <>
      <LibraryScreen />
      <ToastHost />
    </>,
  );
};

describe('the tiles of the own groups', () => {
  it('stand after the muscle groups with the first two letters, and «+ Группа» is the last', () => {
    app.seed({
      [TABLE_NAME.OwnGroups]: [MINE],
      [TABLE_NAME.GroupPlaces]: [place(MINE.id, 12)],
      [TABLE_NAME.Exercises]: [
        makeExercise({ id: testUuid(320), muscleGroup: null, ownGroupId: MINE.id }),
      ],
    });
    openMain();
    expect(tiles()).toHaveLength(13);
    expect(tiles().at(-1)).toBe('Мои базовые, 1 упражнение');
    expect(byTestId(LIBRARY_TEST_ID.group(MINE.id)).textContent).toBe('МоМои базовые1');
    const all = [...document.body.querySelectorAll('[data-testid]')].map((element) =>
      element.getAttribute('data-testid'),
    );
    expect(all.indexOf(NewGroup)).toBeGreaterThan(all.indexOf(LIBRARY_TEST_ID.group(MINE.id)));
    expect(byTestId(NewGroup).getAttribute('aria-label')).toBe('Новая группа');
  });

  it('a rename or an archive of one renders no tile of another', () => {
    const other = makeOwnGroup({ id: testUuid(302), name: 'Дома' });
    app.seed({ [TABLE_NAME.OwnGroups]: [MINE, other] });
    m = mount(<LibraryScreen />);
    m.reset();
    act(() => {
      app.seed({ [TABLE_NAME.OwnGroups]: [{ ...MINE, name: 'Зал' }] });
    });
    expect(m.renders.get('GroupTile')).toBe(1);
    m.reset();
    act(() => {
      app.seed({ [TABLE_NAME.ArchivedGroups]: [makeArchivedGroup({ ownGroupId: MINE.id })] });
    });
    expect(m.renders.get('GroupTile')).toBeUndefined();
    expect(tiles()).toHaveLength(13);
  });

  it('with a chosen type the empty ones and «+ Группа» are not shown', () => {
    app.seed({
      [TABLE_NAME.OwnGroups]: [MINE],
      [TABLE_NAME.GroupPlaces]: [place(MINE.id, 12)],
    });
    openMain();
    tap(LIBRARY_TEST_ID.type('weight_reps'));
    expect(tiles()).toEqual(['Квадрицепс, 1 упражнение']);
    expect(find(NewGroup)).toBeNull();
  });

  it('one in the archive has no tile, and a search finds nothing of it', () => {
    const bench = makeExercise({
      id: testUuid(320),
      name: 'Жим в Смите',
      muscleGroup: null,
      ownGroupId: MINE.id,
    });
    app.seed({
      [TABLE_NAME.OwnGroups]: [MINE],
      [TABLE_NAME.GroupPlaces]: [place(MINE.id, 12)],
      [TABLE_NAME.Exercises]: [bench],
    });
    openMain();
    typeIn(LIBRARY_TEST_ID.Search, 'смит');
    expect(find(LIBRARY_TEST_ID.exercise(bench.id))).not.toBeNull();
    expect(document.body.textContent).toContain('Мои базовые');
    act(() => {
      app.seed({
        [TABLE_NAME.ArchivedGroups]: [
          makeArchivedGroup({ id: testUuid(330), muscleGroup: null, ownGroupId: MINE.id }),
        ],
      });
    });
    expect(find(LIBRARY_TEST_ID.exercise(bench.id))).toBeNull();
    typeIn(LIBRARY_TEST_ID.Search, '');
    expect(tiles()).toHaveLength(12);
  });
});

describe('«Новая группа»', () => {
  beforeEach(() => {
    openMain();
    tap(NewGroup);
  });

  it('asks for a name, creates the group once, opens it and says so', () => {
    expect(byTestId(GroupSheet).textContent).toContain('Новая группа');
    expect(byTestId(GroupName).getAttribute('placeholder')).toBe('Например, Мои базовые');
    typeIn(GroupName, '  Мои базовые ');
    tapTwice(CREATE);
    expect(find(GroupSheet)).toBeNull();
    expect(app.rows(TABLE_NAME.OwnGroups)).toMatchObject([
      { id: testUuid(601), name: 'Мои базовые' },
    ]);
    expect(app.rows(TABLE_NAME.GroupPlaces)).toMatchObject([
      { muscleGroup: null, ownGroupId: testUuid(601), position: 12 },
    ]);
    expect(vi.mocked(router.push).mock.calls).toEqual([[`/(tabs)/library/${testUuid(601)}`]]);
    expect(byTestId(TOAST_TEST_ID).textContent).toBe('Группа создана: Мои базовые');
  });

  it('Enter creates it too', () => {
    typeIn(GroupName, 'Кор');
    pressEnter(GroupName);
    expect(app.rows(TABLE_NAME.OwnGroups)).toMatchObject([{ name: 'Кор' }]);
  });

  it('takes no empty name, and no longer one than the limit', () => {
    expect(isInactive()).toBe(true);
    typeIn(GroupName, '   ');
    expect(isInactive()).toBe(true);
    tap(CREATE);
    pressEnter(GroupName);
    expect(find(GroupSheet)).not.toBeNull();
    expect(app.rows(TABLE_NAME.OwnGroups)).toEqual([]);
    typeIn(GroupName, 'К');
    expect(isInactive()).toBe(false);
    expect(byTestId(GroupName).getAttribute('maxlength')).toBe(String(GROUP_NAME_MAX_LENGTH));
  });

  it('a tap beside the sheet creates nothing', () => {
    typeIn(GroupName, 'Кор');
    tap(PART_TEST_ID.outside(GroupSheet));
    expect(find(GroupSheet)).toBeNull();
    expect(app.rows(TABLE_NAME.OwnGroups)).toEqual([]);
  });
});
