import { COMMAND_KIND } from '@tally/shared/commands';
import { catalogFields, distanceIn, newSet, switchType, weightIn } from '@tally/shared/exercise';
import { NO_GROUP, namedExerciseOf } from '@tally/shared/model';
import { DEADLIFT, makeCatalog, PLANK, SQUAT, TEST_ID, testUuid } from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { expectKept, expectUndone } from '@/lib/runtime/testing/expect-kept';
import { type StartedApp, startApp } from '@/lib/runtime/testing/start-app';
import { readCatalogEditSets, readOwnSets, selectCatalogEdit } from '@/lib/store/selectors';

import {
  type ExerciseDraft,
  openCatalog,
  type OpenedForm,
  openNew,
  openStored,
  savedDraft,
  saveOf,
} from './exercise-draft';

// What the form of an exercise saved, after the app was killed and started again and after «Отменить».

const [SMITH, RUN] = [TEST_ID.Exercise, testUuid(61)];
const [A, B, C, D] = [testUuid(170), testUuid(171), testUuid(172), testUuid(173)];

const kg = (id: string, weight: number) => ({ ...newSet(id), ...weightIn(weight, 'kg'), reps: 5 });

const defaultsOf = (app: StartedApp) => {
  const { settings } = app.state();
  if (settings === null) throw new Error('no settings');
  return settings;
};
const save = (app: StartedApp, opened: OpenedForm, changed: Partial<ExerciseDraft>) =>
  app.run(saveOf(opened, savedDraft(opened, { ...opened.draft, ...changed })));

const makeExercises = (): StartedApp => {
  const app = startApp();
  const empty = { group: NO_GROUP, defaults: defaultsOf(app) };
  save(app, openNew({ ...empty, name: 'Жим в Смите', newId: () => SMITH }), {
    ownEquipment: 'Смит',
    usesOwnEquipment: true,
    ownWeightStep: 7.5,
    usesOwnWeightStep: true,
    weightStepUnit: 'kg',
    restSec: 0,
    sets: [kg(B, 100), { ...kg(A, 102.5), isCustomized: true }],
  });
  const run = openNew({ ...empty, name: 'Бег в парке', newId: () => RUN });
  save(app, run, {
    ...switchType(run.draft, 'cardio', false),
    recordsDistance: true,
    recordsTime: true,
    distanceUnit: 'mi',
    timerMode: 'until_stopped',
    sets: [
      { ...newSet(C), ...distanceIn(3.1, 'mi'), timeSec: 1500 },
      { ...newSet(D), ...distanceIn(0, 'km') },
    ],
  });
  return app;
};

const editOwn = (app: StartedApp, id: string, changed: Partial<ExerciseDraft>) => {
  const row = app.state().exercises[id];
  if (row === undefined) throw new Error(`no exercise: ${id}`);
  return save(app, openStored(row, readOwnSets(app.state(), id), defaultsOf(app), 0), changed);
};

const editCatalog = (app: StartedApp, slug: string, changed: Partial<ExerciseDraft>) => {
  const entry = app.catalog().find((exercise) => exercise.slug === slug);
  if (entry === undefined) throw new Error(`not in the catalog: ${slug}`);
  const defaults = defaultsOf(app);
  const opened = openCatalog({
    slug,
    catalog: catalogFields(entry, defaults.locale),
    row: selectCatalogEdit(app.state(), slug),
    setRows: readCatalogEditSets(app.state(), slug),
    workouts: 0,
    defaults,
    newId: () => TEST_ID.ExerciseEdits,
  });
  return save(app, opened, changed);
};

const editDeadlift = (): StartedApp => {
  const app = startApp();
  const sets = [kg(B, 100), kg(A, 102.5)];
  editCatalog(app, DEADLIFT.slug, { ...NO_GROUP, name: 'Тяга с пола', restSec: 0, sets });
  return app;
};

const archive = ({ run }: StartedApp) =>
  run({
    kind: COMMAND_KIND.ArchiveExercise,
    payload: {
      id: TEST_ID.ArchivedExercise,
      ...namedExerciseOf(DEADLIFT.slug, false),
      editsId: testUuid(85),
    },
  });
const reset = ({ run }: StartedApp, exerciseSlug: string) =>
  run({ kind: COMMAND_KIND.ResetCatalogExercise, payload: { exerciseSlug } });

describe('after the app was killed and started again', () => {
  it('the own exercises have their fields and their sets in order', () => {
    expectKept(makeExercises(), {
      exercises: {
        [SMITH]: {
          name: 'Жим в Смите',
          ownEquipment: 'Смит',
          usesOwnEquipment: true,
          ownWeightStep: 7.5,
          restSec: 0,
        },
        [RUN]: { recordsDistance: true, recordsReps: false, timerMode: 'until_stopped' },
      },
      exerciseSetIds: { [SMITH]: [B, A], [RUN]: [C, D] },
      exerciseSets: {
        [A]: { weight: 102.5, weightUnit: 'kg', reps: 5, isCustomized: true },
        [C]: { distance: 3.1, distanceUnit: 'mi', timeSec: 1500, reps: null },
        [D]: { distance: 0, distanceUnit: 'km', timeSec: null },
      },
    });
  });

  it('cardio saved with another field loses the distance it no longer records, and no time', () => {
    const again = makeExercises().restart();
    editOwn(again, RUN, { recordsDistance: false, recordsReps: true });
    const saved = {
      exercises: {
        [RUN]: {
          recordsDistance: false,
          recordsTime: true,
          recordsReps: true,
          distanceUnit: null,
        },
      },
      exerciseSetIds: { [RUN]: [C, D] },
      exerciseSets: {
        [C]: { distance: null, distanceUnit: null, timeSec: 1500 },
        [D]: { distance: null, distanceUnit: null, timeSec: null },
      },
    };
    expect(again.state()).toMatchObject(saved);
    expectKept(again, saved);
  });

  it('a catalog exercise has its edits and their sets', () => {
    expectKept(editDeadlift(), {
      exerciseEdits: {
        [TEST_ID.ExerciseEdits]: {
          exerciseSlug: 'deadlift',
          name: 'Тяга с пола',
          changesGroup: true,
          muscleGroup: null,
          restSec: 0,
          note: null,
        },
      },
      exerciseEditSetIds: { [TEST_ID.ExerciseEdits]: [B, A] },
    });
  });

  it('an exercise is in the archive', () => {
    const app = startApp();
    archive(app);
    expectKept(app, {
      archivedExercises: { [TEST_ID.ArchivedExercise]: { exerciseSlug: 'deadlift' } },
    });
  });

  it('the edits of an exercise that an updated app retired are there, and named', () => {
    const app = startApp();
    editCatalog(app, PLANK.slug, { note: 'На мате' });
    const updated = app.restart(makeCatalog(2, SQUAT, DEADLIFT, { ...PLANK, isRetired: true }));
    expect(updated.state()).toMatchObject({
      exerciseEdits: { [TEST_ID.ExerciseEdits]: { exerciseSlug: 'plank', note: 'На мате' } },
    });
    reset(updated, PLANK.slug);
    expect(updated.toasts.getState().current).toMatchObject({
      message: { params: { name: 'Планка' } },
    });
  });
});

describe('«Отменить» gives an edited exercise as it was', () => {
  it.each([
    ['its reset', (app: StartedApp) => reset(app, DEADLIFT.slug)],
    ['its archive', archive],
  ])('after %s', (_name, act) => {
    const app = editDeadlift();
    expectUndone(app, () => act(app));
  });
});
