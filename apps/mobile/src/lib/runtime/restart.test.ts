import { COMMAND_KIND, COMMAND_SOURCE, type ImplementedKind } from '@tally/shared/commands';
import { distanceIn, EMPTY_SET_VALUES, newSet, weightIn } from '@tally/shared/exercise';
import {
  groupFieldsOf,
  LOCALE,
  MUSCLE_GROUPS,
  NO_CATALOG_EDITS,
  TABLE_NAMES,
} from '@tally/shared/model';
import {
  DEADLIFT,
  draggedBefore,
  makeCatalog,
  makeExerciseForm,
  PLANK,
  projectDomainState,
  SQUAT,
  TEST_ID,
  testIsoAt,
  testUuid,
} from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import type { ShippedCatalog } from '../db/catalog-store';
import type { LocalDb } from '../db/local-db';
import { SHIPPED_CATALOG, shippedCatalogView } from '../db/shipped-catalog';
import { createSqliteReadModel } from '../db/sqlite-read-model';
import { openMigratedNodeDb } from '../db/testing/node-local-db';
import { snapshotLocalDb } from '../db/testing/snapshot';
import { storedCatalog } from '../db/testing/stored-catalog';
import { createAppStore } from '../store/app-store';
import type { DispatchInput } from '../store/dispatch-types';
import { createShownCatalogStore } from '../store/shown-catalog-store';
import { projectionOf } from '../store/testing/projected';
import { createToastStore } from '../store/toast-store';
import {
  controlledFetch,
  memoryStorage,
  testServerClient,
} from '../sync/testing/controlled-server';
import { manualTimers } from '../sync/testing/manual-timers';
import { createRuntime } from './create-runtime';

// What the user made is there after the app was killed and started again, and «Отменить» gives the
// rows as they were: the production runtime over node:sqlite, without an account and without a
// network. The commands by themselves: packages/shared/src/commands/apply.

const source = COMMAND_SOURCE.Ui;
const CATALOG = makeCatalog(1, SQUAT, DEADLIFT, PLANK);
const [SMITH, RUN] = [TEST_ID.Exercise, testUuid(61)];
const [A, B, C, D] = [testUuid(170), testUuid(171), testUuid(172), testUuid(173)];
const [PRESS, PULL] = [testUuid(210), testUuid(211)];
const [PRESS_SET, PULL_SET] = [testUuid(220), testUuid(221)];

/** An app that starts on what `db` holds; again on the same one, it is the start after a kill. */
const startApp = (db: LocalDb = openMigratedNodeDb(), shippedCatalog: ShippedCatalog = CATALOG) => {
  let ids = 500;
  let seconds = -1;
  const store = createAppStore();
  const toasts = createToastStore();
  const timers = manualTimers();
  const server = controlledFetch(() => Promise.reject(new TypeError('no network')));
  const runtime = createRuntime({
    db,
    store,
    toasts,
    shownCatalog: createShownCatalogStore(),
    client: testServerClient(memoryStorage(), server.fetch, timers),
    deviceId: TEST_ID.Device,
    locale: LOCALE.Ru,
    shippedCatalog,
    clock: () => new Date(testIsoAt((seconds += 1))),
    newId: () => testUuid((ids += 1)),
    timers,
    report: (kind) => {
      throw new Error(`reported: ${kind}`);
    },
    nameUser: () => undefined,
    isActive: () => true,
  });
  const run = <K extends ImplementedKind>(kind: K, payload: DispatchInput<K>['payload']) => {
    const result = runtime.dispatch({ kind, source, payload });
    if (!result.ok) throw new Error(`not applied: ${JSON.stringify(result)}`);
    return result;
  };
  return {
    db,
    server,
    toasts,
    run,
    shown: () => projectionOf(store.getState()),
    /** Every row of the user, as they know it: an «Отменить» writes it with a later clock. */
    rows: () => {
      const model = createSqliteReadModel(db, String(store.getState().settings?.userId));
      return projectDomainState(
        Object.fromEntries(TABLE_NAMES.map((table) => [table, model.rows(table)])),
      );
    },
  };
};

type App = ReturnType<typeof startApp>;

const kg = (id: string, weight: number) => ({ ...newSet(id), ...weightIn(weight, 'kg'), reps: 5 });

const makeExercises = ({ run }: App): void => {
  run(
    COMMAND_KIND.CreateExercise,
    makeExerciseForm({
      name: 'Жим в Смите',
      ownEquipment: 'Смит',
      usesOwnEquipment: true,
      ownWeightStep: 7.5,
      usesOwnWeightStep: true,
      weightStepUnit: 'kg',
      restSec: 0,
      sets: [kg(B, 100), { ...kg(A, 102.5), isCustomized: true }],
    }),
  );
  run(
    COMMAND_KIND.CreateExercise,
    makeExerciseForm({
      id: RUN,
      name: 'Бег в парке',
      type: 'cardio',
      recordsDistance: true,
      recordsTime: true,
      distanceUnit: 'mi',
      timerMode: 'until_stopped',
      sets: [
        { ...newSet(C), ...distanceIn(3.1, 'mi'), timeSec: 1500 },
        { ...newSet(D), ...distanceIn(0, 'km') },
      ],
    }),
  );
};

const editDeadlift = ({ run }: App): void => {
  run(COMMAND_KIND.SaveCatalogExercise, {
    ...NO_CATALOG_EDITS,
    id: TEST_ID.ExerciseEdits,
    exerciseSlug: DEADLIFT.slug,
    name: 'Тяга с пола',
    changesGroup: true,
    restSec: 0,
    sets: [kg(B, 100), kg(A, 102.5)],
  });
};

const archiveDeadlift = ({ run }: App): void => {
  const payload = { id: TEST_ID.ArchivedExercise, exerciseSlug: DEADLIFT.slug };
  run(COMMAND_KIND.ArchiveCatalogExercise, payload);
};

const CHEST = groupFieldsOf('chest');
/** An own group put before «Широчайшие», and «Грудь» in the archive. */
const arrangeGroups = ({ run }: App): void => {
  const placeId = TEST_ID.GroupPlace;
  run(COMMAND_KIND.CreateGroup, { id: TEST_ID.OwnGroup, placeId, name: 'Мои базовые' });
  const keys = draggedBefore([...MUSCLE_GROUPS, TEST_ID.OwnGroup], TEST_ID.OwnGroup, 'lats');
  run(COMMAND_KIND.OrderGroups, {
    order: keys.map(groupFieldsOf),
    placeIds: keys.map((_, n) => testUuid(300 + n)),
  });
  run(COMMAND_KIND.ArchiveGroup, { id: TEST_ID.ArchivedGroup, ...CHEST });
};

/** The own exercise with its set done, then one of the catalog. */
const beginWorkout = (app: App): void => {
  makeExercises(app);
  const { run } = app;
  const workoutId = TEST_ID.Workout;
  const values = { ...EMPTY_SET_VALUES, ...weightIn(60, 'kg'), reps: 8 };
  run(COMMAND_KIND.StartWorkout, { id: workoutId, startedAt: testIsoAt(0) });
  run(COMMAND_KIND.AddWorkoutExercise, {
    id: PRESS,
    workoutId,
    exerciseSlug: null,
    exerciseId: SMITH,
    sets: [{ id: PRESS_SET, ...values }],
  });
  run(COMMAND_KIND.AddWorkoutExercise, {
    id: PULL,
    workoutId,
    exerciseSlug: DEADLIFT.slug,
    exerciseId: null,
    sets: [{ id: PULL_SET, ...values }],
  });
  run(COMMAND_KIND.CompleteWorkoutSet, { id: PRESS_SET, doneAt: testIsoAt(90) });
};

describe('after the app was killed and started again', () => {
  it.each<[string, (app: App) => void, object]>([
    [
      'the own exercises have their fields and their sets in order',
      makeExercises,
      {
        exercises: {
          [SMITH]: { ownEquipment: 'Смит', usesOwnEquipment: true, ownWeightStep: 7.5, restSec: 0 },
          [RUN]: { recordsDistance: true, recordsReps: false, timerMode: 'until_stopped' },
        },
        exerciseSetIds: { [SMITH]: [B, A], [RUN]: [C, D] },
        exerciseSets: {
          [A]: { weight: 102.5, weightUnit: 'kg', reps: 5, isCustomized: true },
          [C]: { distance: 3.1, distanceUnit: 'mi', timeSec: 1500, reps: null },
          [D]: { distance: 0, distanceUnit: 'km', timeSec: null },
        },
      },
    ],
    [
      'a catalog exercise has its edits and their sets',
      editDeadlift,
      {
        exerciseEdits: {
          [TEST_ID.ExerciseEdits]: {
            exerciseSlug: 'deadlift',
            name: 'Тяга с пола',
            changesGroup: true,
            restSec: 0,
            note: null,
          },
        },
        exerciseEditSetIds: { [TEST_ID.ExerciseEdits]: [B, A] },
      },
    ],
    [
      'an exercise is in the archive',
      archiveDeadlift,
      { archivedExercises: { [TEST_ID.ArchivedExercise]: { exerciseSlug: 'deadlift' } } },
    ],
    [
      'the groups have their names, their places and their archive',
      arrangeGroups,
      {
        ownGroups: { [TEST_ID.OwnGroup]: { name: 'Мои базовые' } },
        groupPlaces: { [TEST_ID.GroupPlace]: { ownGroupId: TEST_ID.OwnGroup, position: 2 } },
        archivedGroups: { [TEST_ID.ArchivedGroup]: CHEST },
      },
    ],
    [
      'the workout runs on, with its cards, its numbers and what is done',
      beginWorkout,
      {
        workouts: { [TEST_ID.Workout]: { startedAt: testIsoAt(0), finishedAt: null } },
        workoutExerciseIds: { [TEST_ID.Workout]: [PRESS, PULL] },
        workoutSets: {
          [PRESS_SET]: { weight: 60, reps: 8, doneAt: testIsoAt(90) },
          [PULL_SET]: { weight: 60, reps: 8, doneAt: null },
        },
      },
    ],
  ])('%s', (_name, make, expected) => {
    const app = startApp();
    make(app);
    const shown = app.shown();
    const stored = snapshotLocalDb(app.db);
    const again = startApp(app.db);
    expect(again.shown()).toMatchObject(expected);
    expect(again.shown()).toEqual(shown);
    expect(snapshotLocalDb(app.db)).toEqual(stored);
    expect(again.server.requests).toEqual([]);
  });

  it('the workout goes on: its next set is done', () => {
    const app = startApp();
    beginWorkout(app);
    const again = startApp(app.db);
    again.run(COMMAND_KIND.CompleteWorkoutSet, { id: PULL_SET, doneAt: testIsoAt(200) });
    expect(again.shown()).toMatchObject({
      workoutSets: {
        [PRESS_SET]: { doneAt: testIsoAt(90) },
        [PULL_SET]: { doneAt: testIsoAt(200) },
      },
    });
  });
});

describe('«Отменить»', () => {
  it.each<[string, (app: App) => void, (app: App) => ReturnType<App['run']>]>([
    [
      'the delete of an exercise in the running workout',
      beginWorkout,
      ({ run }) => run(COMMAND_KIND.DeleteExercise, { id: SMITH }),
    ],
    [
      'the reset of a catalog exercise',
      editDeadlift,
      ({ run }) => run(COMMAND_KIND.ResetCatalogExercise, { exerciseSlug: DEADLIFT.slug }),
    ],
    [
      'the archive of an exercise that is edited',
      editDeadlift,
      ({ run }) =>
        run(COMMAND_KIND.ArchiveCatalogExercise, {
          id: TEST_ID.ArchivedExercise,
          exerciseSlug: DEADLIFT.slug,
        }),
    ],
    [
      'the archive of a group',
      arrangeGroups,
      ({ run }) =>
        run(COMMAND_KIND.ArchiveGroup, {
          id: testUuid(43),
          ...groupFieldsOf(TEST_ID.OwnGroup),
        }),
    ],
    ['the return of a group', arrangeGroups, ({ run }) => run(COMMAND_KIND.UnarchiveGroup, CHEST)],
  ])('of %s gives the same rows, and a restart keeps them', (_name, make, act) => {
    const app = startApp();
    make(app);
    const before = app.rows();
    const { inverse } = act(app);
    expect(app.rows()).not.toEqual(before);
    if (inverse === null) throw new Error('no «Отменить»');
    app.run(inverse.kind, inverse.payload);
    expect(app.rows()).toEqual(before);
    expect(startApp(app.db).rows()).toEqual(before);
  });
});

describe('the catalog', () => {
  it('is whole after a first launch without a network', () => {
    const { db, server } = startApp(openMigratedNodeDb(), SHIPPED_CATALOG);
    const stored = storedCatalog(db);
    const slugs = shippedCatalogView().map(({ slug }) => slug);
    expect(Object.keys(stored).sort()).toEqual([...slugs].sort());
    expect(stored.running).toEqual({
      version: SHIPPED_CATALOG.catalogVersion,
      isRetired: false,
      ru: 'Бег',
      synonyms: ['jogging', 'treadmill', 'bieg', 'bieżnia', 'беговая дорожка'],
    });
    expect(server.requests).toEqual([]);
  });

  it('of an updated app that retired an edited exercise leaves the edits, and names it', () => {
    const { db, run } = startApp();
    run(COMMAND_KIND.SaveCatalogExercise, {
      ...NO_CATALOG_EDITS,
      id: TEST_ID.ExerciseEdits,
      exerciseSlug: PLANK.slug,
      note: 'На мате',
      sets: [],
    });
    const later = makeCatalog(2, SQUAT, DEADLIFT, { ...PLANK, isRetired: true });
    const updated = startApp(db, later);
    expect(updated.shown()).toMatchObject({
      exerciseEdits: { [TEST_ID.ExerciseEdits]: { exerciseSlug: 'plank', note: 'На мате' } },
    });
    updated.run(COMMAND_KIND.ResetCatalogExercise, { exerciseSlug: PLANK.slug });
    expect(updated.toasts.getState().current).toMatchObject({
      message: { params: { name: 'Планка' } },
    });
  });
});
