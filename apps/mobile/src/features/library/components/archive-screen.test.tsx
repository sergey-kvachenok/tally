import {
  type GroupKey,
  LIBRARY_TEST_ID,
  LIBRARY_TEST_ID_PREFIX,
  TAB,
  TABLE_NAME,
  tabScreenTestId,
} from '@tally/shared/model';
import {
  DEADLIFT,
  makeArchivedExercise,
  makeArchivedGroup,
  makeCatalog,
  makeExercise,
  makeOwnGroup,
  makeSettings,
  PLANK,
  SQUAT,
  testUuid,
} from '@tally/shared/testing';
import { router } from 'expo-router';
import { act } from 'react';
import { BackHandler } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ToastHost } from '@/components/toast-host';
import { PART_TEST_ID, TOAST_TEST_ID } from '@/components/ui';
import { useIsTabBarShown } from '@/lib/navigation/tab-bar-place';
import { type AppHarness, startAppHarness } from '@/testing/app-harness';
import { mount, type Mounted } from '@/testing/render-harness';
import { gesturesOn } from '@/testing/screen-gestures';

import { chooseType, setQuery } from '../hooks/library-ui-store';
import { ArchiveScreen } from './archive-screen';
import { GroupScreen } from './group-screen';
import { LibraryScreen } from './library-screen';

// «Архив» and a group in it (requirements 4.9), over the real dispatcher and SQLite. Of the catalog
// here the squat is of «Квадрицепс», the deadlift of «Бицепс бедра», the plank of «Пресс».

vi.mock('@/lib/store/new-uuid', () => ({ newUuid: () => testUuid(600) }));

const {
  Menu,
  OpenArchive,
  ArchiveEmpty,
  GroupArchived,
  GroupScreen: GROUP,
  ReturnGroup,
  returnExercise,
  returnGroup,
  archivedGroup,
  exercise: row,
} = LIBRARY_TEST_ID;
const MORE = PART_TEST_ID.menu(tabScreenTestId(TAB.Library));
const MINE = makeOwnGroup({ id: testUuid(301), name: 'Мои базовые' });
const BENCH = makeExercise({
  id: testUuid(320),
  name: 'Жим в Смите',
  muscleGroup: null,
  ownGroupId: MINE.id,
});
const groupRow = (n: number, group: { muscleGroup?: 'quads'; ownGroupId?: string }) =>
  makeArchivedGroup({ id: testUuid(330 + n), muscleGroup: null, ownGroupId: null, ...group });
const alone = (n: number, exerciseSlug: string) =>
  makeArchivedExercise({ id: testUuid(340 + n), exerciseSlug });

let app: AppHarness;
let m: Mounted;
const { find, byTestId, tap, tapTwice, typeIn } = gesturesOn(() => document.body);
const show = (screen: React.JSX.Element) => {
  m = mount(
    <>
      {screen}
      <ToastHost />
    </>,
  );
};
const showGroup = (group: GroupKey) => {
  show(<GroupScreen groupKey={group} />);
};
const toast = () => byTestId(TOAST_TEST_ID).textContent;
const undo = () => {
  tap(PART_TEST_ID.action(TOAST_TEST_ID));
};
/** The names over the parts of the list, and what its rows say, in order. */
const listed = () =>
  [
    ...document.body.querySelectorAll(
      `[role="heading"], [data-testid^="${LIBRARY_TEST_ID_PREFIX.ArchivedGroup}"], [data-testid^="${LIBRARY_TEST_ID_PREFIX.Exercise}"]`,
    ),
  ].map((element) => element.getAttribute('aria-label') ?? element.textContent);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  app = startAppHarness(makeCatalog(1, SQUAT, DEADLIFT, PLANK));
  app.seed({
    [TABLE_NAME.UserSettings]: [makeSettings()],
    [TABLE_NAME.OwnGroups]: [MINE],
    [TABLE_NAME.Exercises]: [BENCH],
  });
});

afterEach(() => {
  m.unmount();
  setQuery('');
  chooseType(null);
  app.stop();
  vi.useRealTimers();
  vi.mocked(router.push).mockReset();
  vi.mocked(router.dismissTo).mockReset();
});

describe('«⋯» of the main screen', () => {
  const lines = () =>
    [...byTestId(Menu).querySelectorAll('[role="menuitem"]')].map(({ textContent }) => textContent);

  it('opens «Архив», once, and says no number while it is empty', () => {
    show(<LibraryScreen />);
    tap(MORE);
    expect(lines()).toEqual(['Порядок групп', 'Архив']);
    tapTwice(OpenArchive);
    expect(vi.mocked(router.push).mock.calls).toEqual([['/(tabs)/library/archive']]);
    expect(find(Menu)).toBeNull();
  });

  it('counts the groups and the exercises that went by themselves, not those that went with a group', () => {
    app.seed({
      [TABLE_NAME.ArchivedGroups]: [
        groupRow(1, { ownGroupId: MINE.id }),
        groupRow(2, { muscleGroup: 'quads' }),
      ],
      [TABLE_NAME.ArchivedExercises]: [alone(1, 'deadlift')],
    });
    show(<LibraryScreen />);
    tap(MORE);
    expect(lines()).toEqual(['Порядок групп', 'Архив3']);
    expect(byTestId(OpenArchive).getAttribute('aria-label')).toBe('Архив, 3');
  });
});

describe('the archive', () => {
  it('says so when it is empty', () => {
    show(<ArchiveScreen />);
    expect(byTestId(ArchiveEmpty).textContent).toBe(
      'Архив пуст. Сюда попадают упражнения и группы, убранные из библиотеки; история и графики сохраняются.',
    );
  });

  it('lists the groups, then the exercises that went by themselves, by group', () => {
    app.seed({
      [TABLE_NAME.ArchivedGroups]: [
        groupRow(1, { ownGroupId: MINE.id }),
        groupRow(2, { muscleGroup: 'quads' }),
      ],
      [TABLE_NAME.ArchivedExercises]: [alone(1, 'deadlift'), alone(2, 'squat')],
    });
    show(<ArchiveScreen />);
    expect(listed()).toEqual([
      'Архив',
      'Группы',
      // The squat went before its group.
      'Квадрицепс, 0 упражнений',
      'Мои базовые, 1 упражнение',
      'Квадрицепс',
      'Присед, Вес',
      'Бицепс бедра',
      'Становая тяга, Вес',
    ]);
  });

  it('a group that comes to it or leaves it renders no row of another', () => {
    const quads = groupRow(2, { muscleGroup: 'quads' });
    app.seed({ [TABLE_NAME.ArchivedGroups]: [groupRow(1, { ownGroupId: MINE.id })] });
    show(<ArchiveScreen />);
    m.reset();
    act(() => {
      app.seed({ [TABLE_NAME.ArchivedGroups]: [quads] });
    });
    expect(m.renders.get('ArchivedGroupRow')).toBe(1);
    m.reset();
    tap(returnGroup('quads'));
    expect(find(archivedGroup('quads'))).toBeNull();
    expect(m.renders.get('ArchivedGroupRow')).toBeUndefined();
  });

  it('a tap on a group opens it, on an exercise its form', () => {
    app.seed({
      [TABLE_NAME.ArchivedGroups]: [groupRow(1, { ownGroupId: MINE.id })],
      [TABLE_NAME.ArchivedExercises]: [alone(1, 'deadlift')],
    });
    show(<ArchiveScreen />);
    tap(archivedGroup(MINE.id));
    tap(row('deadlift'));
    expect(vi.mocked(router.push).mock.calls).toEqual([
      [`/(tabs)/library/${MINE.id}`],
      ['/exercise/deadlift'],
    ]);
  });

  it('«Вернуть» of an exercise says where it went, and «Отменить» puts it back in the archive', () => {
    app.seed({ [TABLE_NAME.ArchivedExercises]: [alone(1, 'deadlift')] });
    const before = app.rows(TABLE_NAME.ArchivedExercises);
    show(<ArchiveScreen />);
    expect(byTestId(returnExercise('deadlift')).getAttribute('aria-label')).toBe(
      'Вернуть: Становая тяга',
    );
    tap(returnExercise('deadlift'));
    expect(toast()).toContain('Вернули: Становая тяга → Бицепс бедра');
    expect(app.rows(TABLE_NAME.ArchivedExercises)).toEqual([]);
    undo();
    expect(app.rows(TABLE_NAME.ArchivedExercises)).toMatchObject(
      before.map(({ id, exerciseSlug }) => ({ id, exerciseSlug })),
    );
    expect(find(row('deadlift'))).not.toBeNull();
  });

  // The example of requirements 4.9.
  it('an exercise whose group is there too comes back without a group, and the group without it', () => {
    app.seed({
      [TABLE_NAME.ArchivedGroups]: [groupRow(1, { muscleGroup: 'quads' })],
      [TABLE_NAME.ArchivedExercises]: [alone(1, 'squat')],
    });
    show(<ArchiveScreen />);
    tap(returnExercise('squat'));
    expect(toast()).toContain('Вернули: Присед → без группы');
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    tap(returnGroup('quads'));
    expect(toast()).toContain('Вернули группу: Квадрицепс');
    expect(find(ArchiveEmpty)).not.toBeNull();
    m.unmount();
    showGroup('quads');
    expect(find(row('squat'))).toBeNull();
    m.unmount();
    showGroup('none');
    expect(find(row('squat'))).not.toBeNull();
  });

  it('a second fast tap does not bring back the row that came under the finger', () => {
    app.seed({ [TABLE_NAME.ArchivedExercises]: [alone(1, 'deadlift'), alone(2, 'squat')] });
    show(<ArchiveScreen />);
    tap(returnExercise('squat'));
    tap(returnExercise('deadlift'));
    expect(app.rows(TABLE_NAME.ArchivedExercises)).toMatchObject([{ exerciseSlug: 'deadlift' }]);
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    tap(returnExercise('deadlift'));
    expect(app.rows(TABLE_NAME.ArchivedExercises)).toEqual([]);
  });
});

describe('a group in the archive', () => {
  const TabBarProbe = () => <i data-testid="tab-bar">{String(useIsTabBarShown())}</i>;

  beforeEach(() => {
    app.seed({ [TABLE_NAME.ArchivedGroups]: [groupRow(1, { ownGroupId: MINE.id })] });
  });

  it('is only looked at: a plaque, no «+» and no «⋯», and its button in the place of the tab bar', () => {
    showGroup(MINE.id);
    const probe = mount(<TabBarProbe />);
    expect(byTestId(GroupArchived).textContent).toBe(
      'Группа в архиве: её не видно в библиотеке и поиске. Упражнения открываются только для просмотра.',
    );
    expect([find(PART_TEST_ID.action(GROUP)), find(PART_TEST_ID.menu(GROUP))]).toEqual([
      null,
      null,
    ]);
    expect(find(row(BENCH.id))).not.toBeNull();
    expect(byTestId('tab-bar').textContent).toBe('false');
    m.unmount();
    expect(byTestId('tab-bar').textContent).toBe('true');
    probe.unmount();
  });

  it('its head scrolls with the exercises, and the types stay as chosen; the button does not scroll', () => {
    const plank = makeExercise({ ...BENCH, id: testUuid(321), name: 'Планка', type: 'time' });
    app.seed({ [TABLE_NAME.Exercises]: [BENCH, plank] });
    showGroup(MINE.id);
    const list = byTestId(row(BENCH.id)).closest(`[data-testid="${GROUP}"] > div + div`);
    const scrolls = (id: string) => list?.contains(byTestId(id)) ?? null;
    const time = LIBRARY_TEST_ID.type('time');
    const button = byTestId(time);
    expect([scrolls(GroupArchived), scrolls(time), scrolls(ReturnGroup)]).toEqual([
      true,
      true,
      false,
    ]);
    tap(time);
    expect([find(row(BENCH.id)), find(row(plank.id)) === null]).toEqual([null, false]);
    // The same button: the head was not made anew.
    expect(byTestId(time)).toBe(button);
    expect(button.getAttribute('aria-selected')).toBe('true');
    // Of a live group it stands over the list.
    tap(ReturnGroup);
    expect(scrolls(time)).toBe(false);
  });

  it('«Назад», of the header and of the system, leads to the archive', () => {
    const pressed: Parameters<typeof BackHandler.addEventListener>[1][] = [];
    const listen = vi
      .spyOn(BackHandler, 'addEventListener')
      .mockImplementation((_event, handler) => {
        pressed.push(handler);
        return { remove: () => undefined };
      });
    showGroup(MINE.id);
    tap(PART_TEST_ID.back(GROUP));
    expect(pressed.at(-1)?.(new Event('back') as never)).toBe(true);
    expect(vi.mocked(router.dismissTo).mock.calls).toEqual([
      ['/(tabs)/library/archive'],
      ['/(tabs)/library/archive'],
    ]);
    listen.mockRestore();
  });

  it('«Вернуть группу» brings it back with its exercises, and it stays open as a live one', () => {
    showGroup(MINE.id);
    tapTwice(ReturnGroup);
    expect(app.rows(TABLE_NAME.ArchivedGroups)).toEqual([]);
    expect(toast()).toContain('Вернули группу: Мои базовые');
    expect(find(GroupArchived)).toBeNull();
    expect(find(PART_TEST_ID.action(GROUP))).not.toBeNull();
    expect(find(row(BENCH.id))).not.toBeNull();
    undo();
    expect(find(GroupArchived)).not.toBeNull();
  });

  it('nothing of it is in the tiles or found', () => {
    show(<LibraryScreen />);
    expect(find(LIBRARY_TEST_ID.group(MINE.id))).toBeNull();
    typeIn(LIBRARY_TEST_ID.Search, 'смит');
    expect(find(LIBRARY_TEST_ID.NothingFound)).not.toBeNull();
  });
});
