import { EXERCISE_TEST_ID, TABLE_NAME } from '@tally/shared/model';
import {
  makeArchivedExercise,
  makeArchivedGroup,
  makeCatalog,
  makeExerciseEdits,
  makeExerciseEditSet,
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

import { StoredExercise } from './stored-exercise';

// The form of an exercise in the archive is only looked at (requirements 4.9), whether the exercise is
// there by itself or with its group. The squat of the catalog is of «Квадрицепс».

vi.mock('@/lib/store/new-uuid', () => ({ newUuid: () => testUuid(600) }));

const { Screen, Archived, Return, Save, Archive, Reset, Sets, Equipment, Rest, Name } =
  EXERCISE_TEST_ID;
const ALONE = makeArchivedExercise({ id: testUuid(701), exerciseSlug: 'squat' });
const GROUP = makeArchivedGroup({ id: testUuid(702), muscleGroup: 'quads', ownGroupId: null });
const EDITS = makeExerciseEdits({
  exerciseSlug: 'squat',
  ownEquipment: 'Смит',
  usesOwnEquipment: true,
  changesEquipment: true,
});

let app: AppHarness;
let m: Mounted;
const { find, byTestId, tap, tapTwice } = gesturesOn(() => document.body);
const open = () => {
  m = mount(
    <>
      <StoredExercise id="squat" />
      <ToastHost />
    </>,
  );
};
const undo = () => {
  tap(PART_TEST_ID.action(TOAST_TEST_ID));
};

beforeEach(() => {
  app = startAppHarness(makeCatalog(1, SQUAT));
  app.seed({
    [TABLE_NAME.UserSettings]: [makeSettings()],
    [TABLE_NAME.ExerciseEdits]: [EDITS],
    [TABLE_NAME.ExerciseEditSets]: [1, 2].map((n) =>
      makeExerciseEditSet({ id: testUuid(710 + n), editsId: EDITS.id, position: n - 1, reps: n }),
    ),
  });
});

afterEach(() => {
  m.unmount();
  app.stop();
  vi.mocked(router.dismissTo).mockReset();
});

describe.each([
  {
    reason: 'by itself',
    rows: { [TABLE_NAME.ArchivedExercises]: [ALONE] },
    says: 'Не видно в библиотеке и поиске. История и графики сохранены. Чтобы изменить — верните.',
    button: 'Вернуть в библиотеку',
  },
  {
    reason: 'with its group',
    rows: { [TABLE_NAME.ArchivedGroups]: [GROUP] },
    says: 'Группа «Квадрицепс» в архиве. История и графики сохранены. Чтобы изменить — верните.',
    button: 'Вернуть группу',
  },
])('an exercise in the archive $reason', ({ rows, says, button }) => {
  beforeEach(() => {
    app.seed(rows);
    open();
  });

  it('says why, and has one button', () => {
    expect(byTestId(Screen).textContent).toContain('В архиве');
    expect(byTestId(Archived).textContent).toBe(says);
    expect(byTestId(Return).textContent).toBe(button);
    expect([find(Save), find(Archive), find(Reset)]).toEqual([null, null, null]);
    expect((byTestId(Name) as HTMLInputElement).value).toBe('Присед');
  });

  it('takes no tap and no text: only the way out and the button do', () => {
    const screen = byTestId(Screen);
    const active = [...screen.querySelectorAll('button:not([disabled])')];
    expect(active.map((element) => element.getAttribute('data-testid'))).toEqual([
      PART_TEST_ID.back(Screen),
      Return,
    ]);
    const fields = [...screen.querySelectorAll('input, textarea')];
    expect(fields.length).toBeGreaterThan(2);
    expect(fields.filter((field) => !field.hasAttribute('readonly'))).toEqual([]);
  });

  it('has no −, +, «+ Подход» and «Удалить», and the choices that were not made are pale', () => {
    expect([
      find(PART_TEST_ID.less(Rest)),
      find(PART_TEST_ID.more(Rest)),
      find(PART_TEST_ID.add(Sets)),
      find(PART_TEST_ID.delete(PART_TEST_ID.open(Sets))),
    ]).toEqual([null, null, null, null]);
    expect(find(PART_TEST_ID.row(Sets, 1))).not.toBeNull();
    expect(find(PART_TEST_ID.toggle(Equipment))).not.toBeNull();
    expect(byTestId(EXERCISE_TEST_ID.type('weight_reps')).style.opacity).toBe('1');
    expect(byTestId(EXERCISE_TEST_ID.type('time')).style.opacity).toBe('0.35');
    expect(byTestId(EXERCISE_TEST_ID.group('chest')).style.opacity).toBe('0.35');
  });

  it('comes back once and opens its group; «Отменить» puts it back as it was', () => {
    const before = [app.rows(TABLE_NAME.ExerciseEdits), app.rows(TABLE_NAME.ExerciseEditSets)];
    tapTwice(Return);
    expect([app.rows(TABLE_NAME.ArchivedExercises), app.rows(TABLE_NAME.ArchivedGroups)]).toEqual([
      [],
      [],
    ]);
    expect(vi.mocked(router.dismissTo).mock.calls).toEqual([['/(tabs)/library/quads']]);
    undo();
    // The form that is still open is of an exercise in the archive again.
    expect(byTestId(Archived).textContent).toBe(says);
    expect([app.rows(TABLE_NAME.ExerciseEdits), app.rows(TABLE_NAME.ExerciseEditSets)]).toEqual(
      before,
    );
  });
});

describe('an exercise in the archive by itself, and its group too', () => {
  beforeEach(() => {
    app.seed({ [TABLE_NAME.ArchivedExercises]: [ALONE], [TABLE_NAME.ArchivedGroups]: [GROUP] });
    open();
  });

  it('comes back without a group, whose list opens; the group stays', () => {
    expect(byTestId(Return).textContent).toBe('Вернуть в библиотеку');
    tap(Return);
    expect(app.rows(TABLE_NAME.ArchivedExercises)).toEqual([]);
    expect(app.rows(TABLE_NAME.ArchivedGroups)).toHaveLength(1);
    expect(byTestId(TOAST_TEST_ID).textContent).toContain('Вернули: Присед → без группы');
    expect(vi.mocked(router.dismissTo).mock.calls).toEqual([['/(tabs)/library/none']]);
  });
});

describe('an open form', () => {
  it('that «Отменить» of a gesture outside takes to the archive becomes one to look at', () => {
    open();
    expect(find(Save)).not.toBeNull();
    act(() => {
      app.seed({ [TABLE_NAME.ArchivedGroups]: [GROUP] });
    });
    expect([find(Save), find(Archived) === null]).toEqual([null, false]);
  });
});
