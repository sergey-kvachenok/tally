import { type GroupKey, LIBRARY_TEST_ID, TABLE_NAME } from '@tally/shared/model';
import {
  makeArchivedExercise,
  makeCatalog,
  makeExercise,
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
import { type AppHarness, startAppHarness } from '@/testing/app-harness';
import { mount, type Mounted } from '@/testing/render-harness';
import { gesturesOn } from '@/testing/screen-gestures';

import { GroupScreen } from './group-screen';

// «⋯» of a group (requirements 4.4, 4.8, 4.9), over the real dispatcher and SQLite.

const ids = vi.hoisted(() => ({ last: 0 }));
vi.mock('@/lib/store/new-uuid', async () => {
  const testing = await import('@tally/shared/testing');
  return { newUuid: () => testing.testUuid(600 + (ids.last += 1)) };
});

const { Menu, Rename, ToArchive, ArchiveSheet, GroupSheet, GroupName } = LIBRARY_TEST_ID;
const MORE = PART_TEST_ID.menu(LIBRARY_TEST_ID.GroupScreen);
const MINE = makeOwnGroup({ id: testUuid(301), name: 'Мои базовые' });
const inMine = (n: number) =>
  makeExercise({
    id: testUuid(320 + n),
    name: `Жим ${String(n)}`,
    muscleGroup: null,
    ownGroupId: MINE.id,
  });

let app: AppHarness;
let m: Mounted;
const { find, byTestId, tap, typeIn } = gesturesOn(() => document.body);
const linesOf = (id: string) =>
  [...byTestId(id).querySelectorAll('[role="menuitem"]')].map(({ textContent }) => textContent);
const open = (group: GroupKey) => {
  m = mount(
    <>
      <GroupScreen groupKey={group} />
      <ToastHost />
    </>,
  );
};
/** Two taps before anything is drawn again. */
const tapTwice = (id: string) => {
  const button = byTestId(id);
  act(() => {
    button.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    button.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
};

beforeEach(() => {
  ids.last = 0;
  app = startAppHarness(makeCatalog(1, SQUAT));
  app.seed({
    [TABLE_NAME.UserSettings]: [makeSettings()],
    [TABLE_NAME.OwnGroups]: [MINE],
    [TABLE_NAME.Exercises]: [inMine(1), inMine(2)],
  });
});

afterEach(() => {
  m.unmount();
  app.stop();
  vi.mocked(router.dismissTo).mockReset();
});

describe('«⋯» of a group', () => {
  it('renames an own group only, and a list that is no group has none', () => {
    open(MINE.id);
    tap(MORE);
    expect(linesOf(Menu)).toEqual(['Переименовать', 'Группу в архив']);
    tap(PART_TEST_ID.outside(Menu));
    expect(find(Menu)).toBeNull();
    m.unmount();
    open('quads');
    tap(MORE);
    expect(linesOf(Menu)).toEqual(['Группу в архив']);
    for (const list of ['cardio', 'none']) {
      m.unmount();
      open(list);
      expect(find(MORE)).toBeNull();
    }
  });

  it('«Переименовать» opens the sheet with the name, and saves the new one without a message', () => {
    open(MINE.id);
    tap(MORE);
    tap(Rename);
    expect(find(Menu)).toBeNull();
    expect(byTestId(GroupSheet).textContent).toContain('Переименовать группу');
    expect((byTestId(GroupName) as HTMLInputElement).value).toBe('Мои базовые');
    typeIn(GroupName, 'База');
    tapTwice(PART_TEST_ID.action(GroupSheet));
    expect(find(GroupSheet)).toBeNull();
    expect(app.rows(TABLE_NAME.OwnGroups)).toMatchObject([{ id: MINE.id, name: 'База' }]);
    expect(byTestId(LIBRARY_TEST_ID.GroupScreen).textContent).toContain('БазаБа2 упражнения');
    expect(find(TOAST_TEST_ID)).toBeNull();
  });
});

describe('«Группу в архив»', () => {
  const ask = () => {
    tap(MORE);
    tap(ToArchive);
  };

  it('first says what will happen; «Отмена» changes nothing', () => {
    open(MINE.id);
    ask();
    const sheet = byTestId(ArchiveSheet).textContent;
    for (const line of [
      'Группу «Мои базовые» в архив?',
      '2 упражнения уйдут в архив вместе с группой',
      'Их не будет в библиотеке, поиске и выборе группы',
      'История и графики сохранятся',
      'Вернуть можно из «⋯ → Архив» — группа вернётся со всеми упражнениями',
    ])
      expect(sheet).toContain(line);
    tap(PART_TEST_ID.cancel(ArchiveSheet));
    expect(find(ArchiveSheet)).toBeNull();
    expect(app.rows(TABLE_NAME.ArchivedGroups)).toEqual([]);
  });

  it('puts the group away once, opens the library and says how many went; «Отменить» brings it back', () => {
    open(MINE.id);
    ask();
    tapTwice(PART_TEST_ID.action(ArchiveSheet));
    expect(app.rows(TABLE_NAME.ArchivedGroups)).toMatchObject([
      { muscleGroup: null, ownGroupId: MINE.id },
    ]);
    expect(vi.mocked(router.dismissTo).mock.calls).toEqual([['/(tabs)/library']]);
    expect(byTestId(TOAST_TEST_ID).textContent).toContain('В архиве: Мои базовые (2 упражнения)');
    tap(PART_TEST_ID.action(TOAST_TEST_ID));
    expect(app.rows(TABLE_NAME.ArchivedGroups)).toEqual([]);
  });

  it('counts only what goes with the group, not what is in the archive by itself', () => {
    app.seed({
      [TABLE_NAME.ArchivedExercises]: [makeArchivedExercise({ exerciseSlug: SQUAT.slug })],
    });
    open('quads');
    ask();
    expect(byTestId(ArchiveSheet).textContent).toContain('0 упражнений уйдут');
  });
});
