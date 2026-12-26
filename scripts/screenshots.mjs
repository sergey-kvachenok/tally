// pnpm screenshots — web previews of every tab in every theme × mode at 390×844, of the library after
// the taps and the typing that open its other states, of the running workout in each of its states and of a
// database that is refused.
// Builds the web target (expo export -p web), serves it with a one-page fallback and captures every preview of apps/mobile/src/lib/preview
// with Playwright (decisions/platform.md). Each capture is checked right before it is written:
// the screen's own testID is on the page with text in it, and the page root says the store holds
// the theme, mode and workout the URL asked for; the library, the form of an exercise
// and the workout also show what is chosen and what the state holds, and nothing of another state
// (libraryStates, formStates, workoutStates). A
// blank, wrong or default page fails the run. First it checks that the start route ("/") opens the first tab.
//
//   node scripts/screenshots.mjs [--skip-export] [--dist <dir>] [--out <dir>] [--locale ru-RU]
//                                [--tabs today,library] [--themes chalk] [--modes light]
//
// Needs a Chromium for Playwright: `npx playwright install chromium`, or point
// PLAYWRIGHT_BROWSERS_PATH at an existing one. Output goes to docs/screenshots/previews
// (ignored). The tabs, themes, modes, testIDs and the preview's query are read from their owners
// (TypeScript files without imports, loaded by Node's type stripping).
import { spawnSync } from 'node:child_process';
import { createReadStream, existsSync, mkdirSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Node loads these import-free files directly; the @tally/shared/model barrel needs a bundler.
// eslint-disable-next-line no-restricted-imports -- see above
import {
  APP_ROUTES,
  EXERCISE_TEST_ID,
  FIRST_TAB,
  LIBRARY_TEST_ID,
  LIBRARY_TEST_ID_PREFIX,
  TAB,
  TABS,
  tabScreenTestId,
  tabTestId,
  WORKOUT_TEST_ID,
} from '../packages/shared/src/model/app-routes.ts';
// eslint-disable-next-line no-restricted-imports -- see above
import {
  CARDIO_FIELD,
  EXERCISE_TYPE,
  MUSCLE_GROUP,
  SET_TIMER_MODE,
} from '../packages/shared/src/model/exercise-constants.ts';
// eslint-disable-next-line no-restricted-imports -- see above
import { LOCALE, LOCALES, THEME_MODE, THEME_NAME } from '../packages/shared/src/model/constants.ts';
import { RUNTIME_FAILED_TEST_ID } from '../apps/mobile/src/components/failure-test-ids.ts';
import { DATABASE_REFUSAL } from '../apps/mobile/src/lib/db/database-refused.ts';
import { PART_TEST_ID, TOAST_TEST_ID } from '../apps/mobile/src/components/ui/part-test-ids.ts';
import {
  PREVIEW_CATALOG,
  PREVIEW_EXERCISE,
  PREVIEW_GROUP,
  PREVIEW_NAME,
  PREVIEW_QUERY,
  PREVIEW_WORKOUT,
  previewSearch,
  previewSelection,
  previewStateAttribute,
} from '../apps/mobile/src/lib/preview/preview-query.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const MOBILE = join(ROOT, 'apps', 'mobile');
const THEMES = Object.values(THEME_NAME);
// The system mode follows the browser; light and dark are captured explicitly.
const MODES = [THEME_MODE.Light, THEME_MODE.Dark];
const byTestId = (testId) => `[data-testid="${testId}"]`;
const tap = (testId) => (page) => page.click(byTestId(testId));
const fill = (testId, text) => (page) => page.fill(byTestId(testId), text);
const type = (text) => fill(LIBRARY_TEST_ID.Search, text);
/** Several gestures, one after another. */
const inOrder =
  (...acts) =>
  async (page) => {
    for (const act of acts) await act(page);
  };

/** Per language, a search that finds an exercise by a synonym, and that synonym in the catalog. */
const FOUND_BY_SYNONYM = {
  [LOCALE.Ru]: { query: 'становая', exercise: 'rack-pull', synonym: 'частичная становая' },
  [LOCALE.En]: { query: 'rdl', exercise: 'romanian-deadlift', synonym: 'rdl' },
  [LOCALE.Pl]: { query: 'rdl', exercise: 'romanian-deadlift', synonym: 'rdl' },
};

/** Per language, the catalog's names of the exercises of PREVIEW_CATALOG. */
const CATALOG_NAME = {
  [LOCALE.Ru]: {
    edited: 'Жим штанги лёжа',
    untouched: 'Становая тяга',
    squat: 'Приседания со штангой',
  },
  [LOCALE.En]: {
    edited: 'Barbell bench press',
    untouched: 'Deadlift',
    squat: 'Barbell back squat',
  },
  [LOCALE.Pl]: {
    edited: 'Wyciskanie sztangi leżąc',
    untouched: 'Martwy ciąg',
    squat: 'Przysiad ze sztangą',
  },
};

const { Type, Group, Exercise } = LIBRARY_TEST_ID_PREFIX;
const { type: typeId, group: groupId, exercise: exerciseId } = LIBRARY_TEST_ID;

/** The form of the exercise of the catalog the preview's user edited. */
const openEdited = inOrder(
  tap(groupId(MUSCLE_GROUP.Chest)),
  tap(exerciseId(PREVIEW_CATALOG.Edited)),
);

/** The form of the user's own exercise of a group. */
const openOwn = inOrder(
  tap(groupId(MUSCLE_GROUP.UpperBack)),
  tap(exerciseId(PREVIEW_EXERCISE.InGroup)),
);
/** The form of an exercise as the catalog has it. */
const openUntouched = inOrder(
  tap(groupId(MUSCLE_GROUP.Hamstrings)),
  tap(exerciseId(PREVIEW_CATALOG.Untouched)),
);

const GROUP_MENU = PART_TEST_ID.menu(LIBRARY_TEST_ID.GroupScreen);
const LIBRARY_MENU = PART_TEST_ID.menu(tabScreenTestId(TAB.Library));
/** An own group, what is asked before it goes to the archive, and the archive. */
const openGroupMenu = inOrder(tap(groupId(PREVIEW_GROUP.Own)), tap(GROUP_MENU));
const openArchiveSheet = inOrder(openGroupMenu, tap(LIBRARY_TEST_ID.ToArchive));
const openArchive = inOrder(tap(LIBRARY_MENU), tap(LIBRARY_TEST_ID.OpenArchive));
/** A group and an exercise in it, both from the archive. */
const openArchivedGroup = inOrder(
  openArchive,
  tap(LIBRARY_TEST_ID.archivedGroup(PREVIEW_GROUP.Archived)),
);
const openArchived = inOrder(openArchive, tap(exerciseId(PREVIEW_CATALOG.Archived)));
const openOrder = inOrder(tap(LIBRARY_MENU), tap(LIBRARY_TEST_ID.OpenOrder));
const middleOf = async (page, testId) => {
  const { x, y, width, height } = await page.locator(byTestId(testId)).boundingBox();
  return [x + width / 2, y + height / 2];
};
/** Holds the element nearly over another one, whose place it takes, and does not let go. */
const holdOver = (testId, otherId) => async (page) => {
  await page.waitForTimeout(SETTLE_MS);
  // A mouse selects text where a finger does not.
  await page.addStyleTag({ content: '* { user-select: none !important; }' });
  const [x, y] = await middleOf(page, otherId);
  await page.mouse.move(...(await middleOf(page, testId)));
  await page.mouse.down();
  await page.mouse.move(x + 14, y + 22, { steps: 5 });
};
/** Two taps this far apart are not one, tapped twice. */
const apart = (page) => page.waitForTimeout(APART_MS);

/**
 * The states of the library: the name of the capture, what the user does, and what tells the state from
 * the others: the testID of what is chosen (absent: there is no such choice), the elements that show
 * text (`text`, a pattern: this one too), and the beginnings of testIDs nothing on the page has.
 */
const libraryStates = (
  { query, exercise, synonym },
  { edited: catalogName, untouched: untouchedName },
) => [
  {
    state: null,
    chosen: typeId(null),
    shows: [groupId(MUSCLE_GROUP.Biceps), LIBRARY_TEST_ID.WithoutGroup],
    hides: [Exercise],
  },
  {
    // An own group with an exercise and an empty one after the muscle groups; none of the archive.
    state: 'own-groups',
    chosen: typeId(null),
    shows: [groupId(PREVIEW_GROUP.Own), groupId(PREVIEW_GROUP.Empty), LIBRARY_TEST_ID.NewGroup],
    hides: [Exercise, groupId(PREVIEW_GROUP.Archived)],
    scrollTo: LIBRARY_TEST_ID.WithoutGroup,
  },
  {
    // The order of the groups, and the archive with a group and an exercise in it.
    state: 'menu',
    act: tap(LIBRARY_MENU),
    shows: [LIBRARY_TEST_ID.Menu],
    text: /^\S.*\n+\S.*\n+2$/,
    hides: [LIBRARY_TEST_ID.Rename, LIBRARY_TEST_ID.ToArchive],
  },
  {
    state: 'order',
    act: openOrder,
    shows: [LIBRARY_TEST_ID.OrderScreen, groupId(PREVIEW_GROUP.Own), groupId(PREVIEW_GROUP.Empty)],
    hides: [Type, LIBRARY_TEST_ID.Search, LIBRARY_TEST_ID.NewGroup, LIBRARY_TEST_ID.WithoutGroup],
  },
  {
    // A tile is lifted, and the others made room for it.
    state: 'order-lifted',
    act: inOrder(openOrder, holdOver(groupId(MUSCLE_GROUP.Chest), groupId(MUSCLE_GROUP.Biceps))),
    chosen: groupId(MUSCLE_GROUP.Chest),
    shows: [LIBRARY_TEST_ID.OrderScreen],
    hides: [Type, LIBRARY_TEST_ID.NewGroup],
  },
  {
    state: 'group-menu',
    act: openGroupMenu,
    shows: [LIBRARY_TEST_ID.Rename, LIBRARY_TEST_ID.ToArchive],
    hides: [LIBRARY_TEST_ID.OpenOrder, LIBRARY_TEST_ID.OpenArchive, LIBRARY_TEST_ID.GroupSheet],
  },
  {
    // The name is not typed yet: its example is in the field.
    state: 'group-new',
    act: tap(LIBRARY_TEST_ID.NewGroup),
    shows: [LIBRARY_TEST_ID.GroupSheet],
    hides: [LIBRARY_TEST_ID.GroupScreen, LIBRARY_TEST_ID.Menu],
  },
  {
    state: 'group-rename',
    act: inOrder(openGroupMenu, tap(LIBRARY_TEST_ID.Rename)),
    shows: [LIBRARY_TEST_ID.GroupScreen, LIBRARY_TEST_ID.GroupSheet],
    hides: [LIBRARY_TEST_ID.Menu, LIBRARY_TEST_ID.ArchiveSheet],
  },
  {
    state: 'group-archive-sheet',
    act: openArchiveSheet,
    shows: [LIBRARY_TEST_ID.ArchiveSheet],
    text: PREVIEW_NAME.OwnGroup,
    hides: [LIBRARY_TEST_ID.Menu, TOAST_TEST_ID],
  },
  {
    state: 'group-archived',
    act: inOrder(openArchiveSheet, tap(PART_TEST_ID.action(LIBRARY_TEST_ID.ArchiveSheet))),
    chosen: typeId(null),
    shows: [TOAST_TEST_ID],
    text: PREVIEW_NAME.OwnGroup,
    hides: [groupId(PREVIEW_GROUP.Own), LIBRARY_TEST_ID.GroupScreen, LIBRARY_TEST_ID.ArchiveSheet],
    scrollTo: LIBRARY_TEST_ID.WithoutGroup,
  },
  {
    state: 'archive',
    act: openArchive,
    shows: [
      LIBRARY_TEST_ID.archivedGroup(PREVIEW_GROUP.Archived),
      exerciseId(PREVIEW_CATALOG.Archived),
    ],
    hides: [LIBRARY_TEST_ID.ArchiveEmpty, exerciseId(PREVIEW_EXERCISE.InArchivedGroup)],
  },
  {
    state: 'archive-empty',
    act: inOrder(
      openArchive,
      tap(LIBRARY_TEST_ID.returnGroup(PREVIEW_GROUP.Archived)),
      apart,
      tap(LIBRARY_TEST_ID.returnExercise(PREVIEW_CATALOG.Archived)),
    ),
    shows: [LIBRARY_TEST_ID.ArchiveEmpty],
    hides: [Exercise],
  },
  {
    state: 'archived-group',
    act: openArchivedGroup,
    shows: [
      LIBRARY_TEST_ID.GroupArchived,
      LIBRARY_TEST_ID.ReturnGroup,
      exerciseId(PREVIEW_EXERCISE.InArchivedGroup),
    ],
    hides: [GROUP_MENU, PART_TEST_ID.action(LIBRARY_TEST_ID.GroupScreen)],
  },
  {
    state: 'bodyweight',
    act: tap(typeId(EXERCISE_TYPE.Bodyweight)),
    chosen: typeId(EXERCISE_TYPE.Bodyweight),
    shows: [groupId(MUSCLE_GROUP.Chest)],
    // No exercise for the biceps, and none without a group, is done with the body's own weight.
    hides: [Exercise, groupId(MUSCLE_GROUP.Biceps), LIBRARY_TEST_ID.WithoutGroup],
  },
  {
    state: 'cardio',
    act: tap(typeId(EXERCISE_TYPE.Cardio)),
    chosen: typeId(EXERCISE_TYPE.Cardio),
    shows: [exerciseId('running')],
    hides: [Group],
  },
  {
    state: 'search',
    act: type(query),
    shows: [exerciseId(exercise)],
    text: synonym,
    hides: [Type, Group, LIBRARY_TEST_ID.NothingFound],
  },
  {
    // The name of the catalog stands under the user's.
    state: 'search-catalog-name',
    act: type(catalogName),
    shows: [exerciseId(PREVIEW_CATALOG.Edited)],
    text: new RegExp(`^.+\\n+${catalogName}$`),
    hides: [Type, Group, LIBRARY_TEST_ID.NothingFound],
  },
  {
    // The row has the name of the catalog again, and the toast says it.
    state: 'catalog-reset',
    act: inOrder(openEdited, tap(EXERCISE_TEST_ID.Reset)),
    chosen: typeId(null),
    shows: [LIBRARY_TEST_ID.GroupScreen, exerciseId(PREVIEW_CATALOG.Edited), TOAST_TEST_ID],
    text: catalogName,
    hides: [Group, EXERCISE_TEST_ID.Screen],
  },
  {
    // The group is without the exercise, and the toast names it.
    state: 'exercise-deleted',
    act: inOrder(
      openOwn,
      tap(EXERCISE_TEST_ID.Delete),
      tap(PART_TEST_ID.action(EXERCISE_TEST_ID.DeleteSheet)),
    ),
    chosen: typeId(null),
    shows: [TOAST_TEST_ID],
    text: PREVIEW_NAME.InGroup,
    hides: [Group, exerciseId(PREVIEW_EXERCISE.InGroup), EXERCISE_TEST_ID.Screen],
  },
  {
    state: 'exercise-archived',
    act: inOrder(openUntouched, tap(EXERCISE_TEST_ID.Archive)),
    chosen: typeId(null),
    shows: [TOAST_TEST_ID],
    text: untouchedName,
    hides: [Group, exerciseId(PREVIEW_CATALOG.Untouched), EXERCISE_TEST_ID.Screen],
  },
  {
    state: 'nothing-found',
    act: type('йога'),
    shows: [LIBRARY_TEST_ID.NothingFound, LIBRARY_TEST_ID.Create],
    hides: [Type, Group, Exercise],
  },
  {
    state: 'group',
    act: tap(groupId(MUSCLE_GROUP.Shoulders)),
    chosen: typeId(null),
    shows: [LIBRARY_TEST_ID.GroupScreen, exerciseId('arnold-press')],
    hides: [Group],
  },
  {
    // Its form is saved: the list of cardio opens with the row marked, which says its name twice.
    state: 'cardio-saved',
    act: inOrder(
      tap(typeId(EXERCISE_TYPE.Cardio)),
      tap(exerciseId(PREVIEW_EXERCISE.Cardio)),
      tap(EXERCISE_TEST_ID.Save),
    ),
    shows: [exerciseId(PREVIEW_EXERCISE.Cardio)],
    text: /^(.+)\s+\1$/,
    hides: [Group, Type],
  },
  {
    state: 'without-group',
    act: tap(LIBRARY_TEST_ID.WithoutGroup),
    shows: [LIBRARY_TEST_ID.GroupScreen, exerciseId(PREVIEW_EXERCISE.WithoutGroup)],
    hides: [Group, Type],
  },
];

const {
  Sets,
  Units,
  Fields,
  WeightStep,
  Equipment,
  Note,
  Reset,
  type: formTypeId,
  timer: timerId,
} = EXERCISE_TEST_ID;
/** How the testIDs of every timer card and of every muscle group of the form begin. */
const TIMER = timerId('');
const TIMER_PLANNED = timerId(SET_TIMER_MODE.Planned);
const FORM_GROUP = EXERCISE_TEST_ID.group('');
/** The user's own choice of an open fold; a folded one has none. */
const ownOf = (fold) => `${fold}-own`;

/** The name of an exercise the library has not. */
const NEW_NAME = 'Жим в Смите';
/** The form of a new exercise, opened from the group «Плечи»; its name is typed. */
const openForm = inOrder(
  tap(groupId(MUSCLE_GROUP.Shoulders)),
  tap(PART_TEST_ID.action(LIBRARY_TEST_ID.GroupScreen)),
  fill(EXERCISE_TEST_ID.Name, NEW_NAME),
);

/** The same form of cardio, after a tap on each of `fields`; a new one has the distance and the time. */
const openCardioForm = (...fields) =>
  inOrder(
    openForm,
    tap(formTypeId(EXERCISE_TYPE.Cardio)),
    ...fields.map((field) => tap(`${Fields}-${field}`)),
  );

/** The states of the form of an exercise, as `libraryStates`; `scrollTo` is brought into view. */
const formStates = [
  {
    // «История и прогресс» with the number of finished workouts.
    state: 'form-history',
    workout: PREVIEW_WORKOUT.Past,
    act: openUntouched,
    shows: [EXERCISE_TEST_ID.History],
    text: /· 3 /,
    inactive: EXERCISE_TEST_ID.History,
    hides: [Reset],
    scrollTo: EXERCISE_TEST_ID.Archive,
  },
  {
    // Without one it has no number.
    state: 'form-history-none',
    act: openUntouched,
    shows: [EXERCISE_TEST_ID.History],
    text: /^\D+$/,
    inactive: EXERCISE_TEST_ID.History,
    hides: [Reset],
    scrollTo: EXERCISE_TEST_ID.Archive,
  },
  {
    state: 'form',
    act: inOrder(openForm, tap(PART_TEST_ID.add(Sets))),
    chosen: formTypeId(EXERCISE_TYPE.WeightReps),
    shows: [
      PART_TEST_ID.row(Sets, 0),
      PART_TEST_ID.delete(PART_TEST_ID.open(Sets)),
      WeightStep,
      Equipment,
    ],
    hides: [ownOf(WeightStep), ownOf(Equipment), LIBRARY_TEST_ID.Lookalike],
  },
  {
    // «е» for «ё» and one letter wrong.
    state: 'form-lookalike',
    act: inOrder(openForm, fill(EXERCISE_TEST_ID.Name, 'Жим лежа с паузай')),
    chosen: formTypeId(EXERCISE_TYPE.WeightReps),
    shows: [LIBRARY_TEST_ID.Lookalike],
    text: PREVIEW_NAME.Edited,
    hides: [EXERCISE_TEST_ID.Delete, EXERCISE_TEST_ID.Archive],
  },
  {
    // Opened from an own group, which is chosen.
    state: 'form-own-group',
    act: inOrder(
      tap(groupId(PREVIEW_GROUP.Own)),
      tap(PART_TEST_ID.action(LIBRARY_TEST_ID.GroupScreen)),
    ),
    chosen: EXERCISE_TEST_ID.group(PREVIEW_GROUP.Own),
    shows: [EXERCISE_TEST_ID.group(PREVIEW_GROUP.Own)],
    hides: [EXERCISE_TEST_ID.group(PREVIEW_GROUP.Archived)],
    scrollTo: EXERCISE_TEST_ID.group(PREVIEW_GROUP.Own),
  },
  {
    // In the archive by itself.
    state: 'form-archived',
    act: openArchived,
    chosen: formTypeId(EXERCISE_TYPE.WeightReps),
    shows: [EXERCISE_TEST_ID.Archived, EXERCISE_TEST_ID.Return],
    hides: [EXERCISE_TEST_ID.Save, EXERCISE_TEST_ID.Archive, PART_TEST_ID.add(Sets)],
  },
  {
    state: 'form-group-archived',
    act: inOrder(openArchivedGroup, tap(exerciseId(PREVIEW_EXERCISE.InArchivedGroup))),
    chosen: formTypeId(EXERCISE_TYPE.WeightReps),
    shows: [EXERCISE_TEST_ID.Archived],
    text: PREVIEW_NAME.ArchivedGroup,
    hides: [EXERCISE_TEST_ID.Save, EXERCISE_TEST_ID.Delete, PART_TEST_ID.add(Sets)],
  },
  {
    state: 'form-bodyweight',
    act: inOrder(openForm, tap(formTypeId(EXERCISE_TYPE.Bodyweight))),
    chosen: formTypeId(EXERCISE_TYPE.Bodyweight),
    shows: [Units, `${Sets}-open-weight`, WeightStep],
    hides: [Equipment],
  },
  {
    state: 'form-time',
    act: inOrder(openForm, tap(formTypeId(EXERCISE_TYPE.Time))),
    chosen: formTypeId(EXERCISE_TYPE.Time),
    shows: [`${Sets}-open-timeSec`],
    hides: [Units, WeightStep, Equipment],
  },
  {
    state: 'form-timer',
    act: inOrder(
      openForm,
      tap(formTypeId(EXERCISE_TYPE.Time)),
      fill(`${Sets}-open-timeSec-field`, '1:30'),
      tap(timerId(SET_TIMER_MODE.UntilStopped)),
    ),
    chosen: timerId(SET_TIMER_MODE.UntilStopped),
    // The time of the first set and 36 seconds more.
    shows: [timerId(SET_TIMER_MODE.UntilStopped)],
    text: /2:06/,
    hides: [Units, WeightStep, Equipment],
    scrollTo: Note,
  },
  {
    state: 'form-cardio',
    act: openCardioForm(),
    chosen: formTypeId(EXERCISE_TYPE.Cardio),
    shows: [Units, `${Sets}-open-distance`, `${Sets}-open-timeSec`, TIMER_PLANNED],
    hides: [`${Sets}-open-reps`, WeightStep, Equipment, FORM_GROUP],
  },
  {
    state: 'form-cardio-time-reps',
    act: openCardioForm(CARDIO_FIELD.Reps, CARDIO_FIELD.Distance),
    chosen: TIMER_PLANNED,
    shows: [`${Sets}-open-timeSec`, `${Sets}-open-reps`],
    hides: [Units, `${Sets}-open-distance`, FORM_GROUP],
    scrollTo: Note,
  },
  {
    state: 'form-cardio-distance',
    act: openCardioForm(CARDIO_FIELD.Time),
    chosen: formTypeId(EXERCISE_TYPE.Cardio),
    shows: [Units, `${Sets}-open-distance`],
    hides: [`${Sets}-open-timeSec`, `${Sets}-open-reps`, TIMER, FORM_GROUP],
  },
  {
    state: 'form-weight-step',
    act: inOrder(openForm, tap(PART_TEST_ID.toggle(WeightStep))),
    shows: [ownOf(WeightStep)],
    hides: [ownOf(Equipment)],
    scrollTo: Equipment,
  },
  {
    state: 'form-equipment',
    act: inOrder(openForm, tap(PART_TEST_ID.toggle(Equipment))),
    shows: [ownOf(Equipment)],
    hides: [ownOf(WeightStep)],
    scrollTo: Note,
  },
  {
    state: 'form-own',
    act: openOwn,
    chosen: EXERCISE_TEST_ID.group(MUSCLE_GROUP.UpperBack),
    // Three stored sets: the first is open.
    shows: [PART_TEST_ID.row(Sets, 1), PART_TEST_ID.row(Sets, 2), Equipment],
    hides: [PART_TEST_ID.row(Sets, 0), ownOf(Equipment), Reset],
  },
  {
    state: 'form-own-delete',
    act: openOwn,
    shows: [EXERCISE_TEST_ID.Delete],
    hides: [EXERCISE_TEST_ID.Archive, Reset, EXERCISE_TEST_ID.DeleteSheet],
    scrollTo: EXERCISE_TEST_ID.Delete,
  },
  {
    state: 'form-own-delete-sheet',
    act: inOrder(openOwn, tap(EXERCISE_TEST_ID.Delete)),
    shows: [EXERCISE_TEST_ID.DeleteSheet],
    text: PREVIEW_NAME.InGroup,
    hides: [EXERCISE_TEST_ID.Archive, TOAST_TEST_ID],
  },
  {
    // The exercise is in the running workout, two of its sets done.
    state: 'form-own-delete-sheet-workout',
    workout: PREVIEW_WORKOUT.Own,
    act: inOrder(openOwn, tap(EXERCISE_TEST_ID.Delete)),
    shows: [EXERCISE_TEST_ID.DeleteSheet],
    text: /\b2\b/,
    hides: [EXERCISE_TEST_ID.Archive, TOAST_TEST_ID],
  },
  {
    // One empty set, and what the catalog says.
    state: 'form-catalog',
    act: openUntouched,
    chosen: EXERCISE_TEST_ID.group(MUSCLE_GROUP.Hamstrings),
    shows: [PART_TEST_ID.open(Sets), Equipment],
    hides: [PART_TEST_ID.row(Sets, 1), Reset],
  },
  {
    state: 'form-catalog-archive',
    act: openUntouched,
    shows: [EXERCISE_TEST_ID.Archive],
    hides: [EXERCISE_TEST_ID.Delete, Reset],
    scrollTo: EXERCISE_TEST_ID.Archive,
  },
  {
    state: 'form-catalog-edited',
    act: openEdited,
    chosen: EXERCISE_TEST_ID.group(MUSCLE_GROUP.Chest),
    shows: [PART_TEST_ID.row(Sets, 1), Reset],
    hides: [PART_TEST_ID.row(Sets, 2)],
    scrollTo: Reset,
  },
];

const openSheet = tap(WORKOUT_TEST_ID.Add);
/** The form of a new exercise, opened from the search of that sheet with the text as its name. */
const openWorkoutForm = inOrder(
  openSheet,
  fill(WORKOUT_TEST_ID.AddSearch, NEW_NAME),
  tap(WORKOUT_TEST_ID.Create),
);
/** The numbers of the open set. */
const WEIGHT_FIELD = `${WORKOUT_TEST_ID.Set}-weight`;
/** What only an open set of several, the first, a middle or the last, has around it. */
const { PagesBefore, PagesAfter, Line, Rows, Complete, Begun } = WORKOUT_TEST_ID;
const INACTIVE = '[aria-disabled="true"]';

/** «Сегодня» while no workout runs. */
const idleToday = { shows: [WORKOUT_TEST_ID.Start], hides: [WORKOUT_TEST_ID.Running] };

const finishWorkout = inOrder(
  tap(WORKOUT_TEST_ID.Finish),
  apart,
  tap(PART_TEST_ID.action(WORKOUT_TEST_ID.FinishSheet)),
);
/** The form of the own exercise of the workout that was just finished, which began with it. */
const openOwnAfterFinish = inOrder(finishWorkout, tap(tabTestId(TAB.Library)), openOwn);

/**
 * The workout, and what only each of its states shows; `left` is the workout that runs at the end, when it
 * is not the one the preview began with.
 */
const workoutStates = (words) => [
  {
    state: 'workout-empty',
    workout: PREVIEW_WORKOUT.Empty,
    shows: [WORKOUT_TEST_ID.Empty, WORKOUT_TEST_ID.Clock],
    hides: [WORKOUT_TEST_ID.card(0), WORKOUT_TEST_ID.AddSheet],
  },
  {
    state: 'workout-first',
    workout: PREVIEW_WORKOUT.First,
    shows: [WORKOUT_TEST_ID.card(0)],
    text: words.squat,
    exists: [PagesAfter],
    hides: [PagesBefore, Begun, WORKOUT_TEST_ID.Empty],
  },
  {
    state: 'workout-middle',
    workout: PREVIEW_WORKOUT.Middle,
    shows: [WORKOUT_TEST_ID.Set, Line],
    exists: [PagesBefore, PagesAfter],
    hides: [Begun],
  },
  {
    // A tap on the edges over the open set: every set has its row, the open one its place among them.
    state: 'workout-spread',
    workout: PREVIEW_WORKOUT.Middle,
    act: tap(PART_TEST_ID.toggle(PagesBefore)),
    shows: [PART_TEST_ID.row(Rows, 0), PART_TEST_ID.row(Rows, 4), PART_TEST_ID.toggle(Rows)],
    inside: [Rows, WORKOUT_TEST_ID.Set],
    hides: [Line, PagesBefore, PagesAfter],
  },
  {
    // The last set chosen there is the top page, though it is not its turn.
    state: 'workout-chosen',
    workout: PREVIEW_WORKOUT.Middle,
    act: inOrder(tap(PART_TEST_ID.toggle(Line)), apart, tap(PART_TEST_ID.row(Rows, 4))),
    shows: [WORKOUT_TEST_ID.Set, Line],
    exists: [PagesBefore],
    hides: [PagesAfter, Rows],
  },
  {
    // A done set is corrected: it stays on top after «Сохранить», and the message has no «Отменить».
    state: 'workout-corrected',
    workout: PREVIEW_WORKOUT.Middle,
    act: inOrder(
      tap(PART_TEST_ID.toggle(Line)),
      apart,
      tap(PART_TEST_ID.row(Rows, 0)),
      apart,
      tap(Complete),
    ),
    shows: [WORKOUT_TEST_ID.Set, Line, TOAST_TEST_ID],
    exists: [PagesAfter],
    hides: [PagesBefore, Rows, PART_TEST_ID.action(TOAST_TEST_ID)],
  },
  {
    // With every set done the new one is open among the rows.
    state: 'workout-set-added',
    workout: PREVIEW_WORKOUT.Last,
    act: inOrder(tap(Complete), apart, tap(PART_TEST_ID.add(Rows))),
    shows: [PART_TEST_ID.row(Rows, 4), PART_TEST_ID.toggle(Rows)],
    inside: [Rows, WORKOUT_TEST_ID.Set],
    hides: [Line, PART_TEST_ID.row(Rows, 5)],
    scrollTo: PART_TEST_ID.toggle(Rows),
  },
  {
    state: 'workout-set-deleted',
    workout: PREVIEW_WORKOUT.Middle,
    act: inOrder(
      tap(PART_TEST_ID.toggle(Line)),
      apart,
      tap(PART_TEST_ID.delete(WORKOUT_TEST_ID.Set)),
    ),
    shows: [PART_TEST_ID.row(Rows, 0), PART_TEST_ID.action(TOAST_TEST_ID)],
    hides: [Line, PART_TEST_ID.row(Rows, 4)],
  },
  {
    // The weight step shows its choices in the open set.
    state: 'workout-weight-step',
    workout: PREVIEW_WORKOUT.Middle,
    act: tap(PART_TEST_ID.toggle(WORKOUT_TEST_ID.WeightStep)),
    shows: [WORKOUT_TEST_ID.WeightStep, Complete],
    inside: [WORKOUT_TEST_ID.Set, WORKOUT_TEST_ID.WeightStep],
    exists: [PagesBefore, PagesAfter],
    hides: [Rows],
  },
  {
    // Its last set is done: the rows stay, and nothing is left to stack them under.
    state: 'workout-all-done',
    workout: PREVIEW_WORKOUT.Last,
    act: tap(Complete),
    shows: [0, 1, 2, 3, 4].map((index) => PART_TEST_ID.row(Rows, index)),
    hides: [WORKOUT_TEST_ID.Set, PART_TEST_ID.toggle(Rows), Line],
  },
  {
    state: 'workout-last',
    workout: PREVIEW_WORKOUT.Last,
    shows: [WORKOUT_TEST_ID.Set, Line],
    exists: [PagesBefore],
    hides: [PagesAfter, Begun],
  },
  {
    // One set with nothing in it: no line of sets, and «Готово» takes no tap.
    state: 'workout-unfilled',
    workout: PREVIEW_WORKOUT.Unfilled,
    shows: [WORKOUT_TEST_ID.Set, Complete],
    inactive: Complete,
    hides: [Line, PagesBefore, PagesAfter],
  },
  {
    state: 'workout-several',
    workout: PREVIEW_WORKOUT.Several,
    shows: [WORKOUT_TEST_ID.card(0), WORKOUT_TEST_ID.card(1), WORKOUT_TEST_ID.card(2)],
    // The first is finished, the second is open at its second set.
    labels: { [WORKOUT_TEST_ID.card(0)]: /\b3\D+3\b/, [WORKOUT_TEST_ID.card(2)]: /\b0\D+2\b/ },
    inside: [WORKOUT_TEST_ID.card(1), WORKOUT_TEST_ID.Set],
    exists: [PagesBefore, PagesAfter],
    hides: [Begun],
  },
  {
    // The third exercise is opened while the second is begun.
    state: 'workout-begun',
    workout: PREVIEW_WORKOUT.Several,
    act: tap(WORKOUT_TEST_ID.card(2)),
    shows: [Begun],
    text: words.untouched,
    hides: [PagesBefore],
  },
  {
    // The second number is still being typed, and «Готово» is ready to take it.
    state: 'workout-typed',
    workout: PREVIEW_WORKOUT.Unfilled,
    act: inOrder(
      fill(`${WEIGHT_FIELD}-field`, '80'),
      fill(`${WORKOUT_TEST_ID.Set}-reps-field`, '8'),
    ),
    shows: [Complete],
    active: Complete,
    hides: [Line],
  },
  {
    state: 'workout-cancel',
    workout: PREVIEW_WORKOUT.First,
    shows: [WORKOUT_TEST_ID.Cancel],
    hides: [WORKOUT_TEST_ID.Finish],
    scrollTo: WORKOUT_TEST_ID.Cancel,
  },
  {
    // At once: «Сегодня», and a message with «Отменить».
    state: 'workout-cancelled',
    workout: PREVIEW_WORKOUT.First,
    act: tap(WORKOUT_TEST_ID.Cancel),
    left: PREVIEW_WORKOUT.None,
    shows: [WORKOUT_TEST_ID.Start, PART_TEST_ID.action(TOAST_TEST_ID)],
    hides: [WORKOUT_TEST_ID.Screen, WORKOUT_TEST_ID.Running],
  },
  {
    state: 'workout-back',
    workout: PREVIEW_WORKOUT.First,
    act: inOrder(tap(WORKOUT_TEST_ID.Cancel), tap(PART_TEST_ID.action(TOAST_TEST_ID))),
    shows: [WORKOUT_TEST_ID.card(0), WORKOUT_TEST_ID.Set],
    hides: [TOAST_TEST_ID],
  },
  {
    // Over the spread sets, of the last workout with it, though an earlier one was stronger.
    state: 'workout-last-time',
    workout: PREVIEW_WORKOUT.Past,
    act: tap(PART_TEST_ID.toggle(Line)),
    shows: [WORKOUT_TEST_ID.LastTime],
    text: /102.5×5 · 102.5×5 · 100×5$/,
    exists: [Rows],
    hides: [Line],
  },
  {
    // It starts from its best time, 100×5, and not from the last, 90×8.
    state: 'workout-best-time',
    workout: PREVIEW_WORKOUT.Past,
    act: inOrder(
      openSheet,
      tap(WORKOUT_TEST_ID.FoldAll),
      tap(WORKOUT_TEST_ID.offered(PREVIEW_CATALOG.Untouched)),
    ),
    shows: [Line],
    text: /^95×5\s*·\s*100×5$/,
    inside: [WORKOUT_TEST_ID.card(1), WORKOUT_TEST_ID.Set],
    hides: [WORKOUT_TEST_ID.LastTime, WORKOUT_TEST_ID.AddSheet],
  },
  {
    state: 'workout-finish',
    workout: PREVIEW_WORKOUT.Middle,
    shows: [WORKOUT_TEST_ID.Finish],
    hides: [WORKOUT_TEST_ID.Cancel],
    scrollTo: WORKOUT_TEST_ID.Finish,
  },
  {
    // 4 of 8 are done, 4 are not.
    state: 'workout-finish-sheet',
    workout: PREVIEW_WORKOUT.Several,
    act: tap(WORKOUT_TEST_ID.Finish),
    shows: [WORKOUT_TEST_ID.FinishSheet],
    text: /\b4\D+8\D+4\b/,
    hides: [TOAST_TEST_ID],
  },
  {
    // All 5 are done: the sheet has no other number.
    state: 'workout-finish-sheet-done',
    workout: PREVIEW_WORKOUT.Last,
    act: inOrder(tap(Complete), apart, tap(WORKOUT_TEST_ID.Finish)),
    shows: [WORKOUT_TEST_ID.FinishSheet],
    text: /^\D+5\D+5\D+$/,
    hides: [TOAST_TEST_ID],
  },
  {
    // «Сегодня» again, and a message without «Отменить».
    state: 'workout-finished',
    workout: PREVIEW_WORKOUT.Several,
    act: finishWorkout,
    left: PREVIEW_WORKOUT.None,
    shows: [WORKOUT_TEST_ID.Start, TOAST_TEST_ID],
    hides: [WORKOUT_TEST_ID.Screen, PART_TEST_ID.action(TOAST_TEST_ID)],
  },
  {
    // An own exercise with a finished workout.
    state: 'form-own-archive',
    workout: PREVIEW_WORKOUT.Own,
    act: openOwnAfterFinish,
    left: PREVIEW_WORKOUT.None,
    shows: [EXERCISE_TEST_ID.Archive],
    hides: [EXERCISE_TEST_ID.Delete, Reset],
    scrollTo: EXERCISE_TEST_ID.Archive,
  },
  {
    // It stands in the archive beside the one of the catalog.
    state: 'archive-own',
    workout: PREVIEW_WORKOUT.Own,
    act: inOrder(
      openOwnAfterFinish,
      tap(EXERCISE_TEST_ID.Archive),
      tap(PART_TEST_ID.back(LIBRARY_TEST_ID.GroupScreen)),
      openArchive,
    ),
    left: PREVIEW_WORKOUT.None,
    shows: [exerciseId(PREVIEW_EXERCISE.InGroup)],
    text: PREVIEW_NAME.InGroup,
    hides: [LIBRARY_TEST_ID.ArchiveEmpty],
  },
  {
    state: 'workout-add',
    workout: PREVIEW_WORKOUT.Empty,
    act: openSheet,
    shows: [WORKOUT_TEST_ID.FoldAll, WORKOUT_TEST_ID.group(MUSCLE_GROUP.Chest)],
    hides: [WORKOUT_TEST_ID.offered('')],
  },
  {
    state: 'workout-add-open',
    workout: PREVIEW_WORKOUT.Empty,
    act: inOrder(openSheet, tap(WORKOUT_TEST_ID.group(MUSCLE_GROUP.Chest))),
    shows: [WORKOUT_TEST_ID.offered(PREVIEW_CATALOG.Edited)],
    text: PREVIEW_NAME.Edited,
    hides: [WORKOUT_TEST_ID.offered(PREVIEW_CATALOG.Untouched)],
  },
  {
    state: 'workout-add-search',
    workout: PREVIEW_WORKOUT.Empty,
    act: inOrder(openSheet, fill(WORKOUT_TEST_ID.AddSearch, words.untouched)),
    shows: [WORKOUT_TEST_ID.offered(PREVIEW_CATALOG.Untouched)],
    text: words.untouched,
    hides: [WORKOUT_TEST_ID.FoldAll, WORKOUT_TEST_ID.group(''), WORKOUT_TEST_ID.NothingFound],
  },
  {
    state: 'workout-add-nothing-found',
    workout: PREVIEW_WORKOUT.Empty,
    act: inOrder(openSheet, fill(WORKOUT_TEST_ID.AddSearch, NEW_NAME)),
    shows: [WORKOUT_TEST_ID.NothingFound, WORKOUT_TEST_ID.Create],
    hides: [WORKOUT_TEST_ID.FoldAll, WORKOUT_TEST_ID.offered('')],
  },
  {
    // The form of the workout: no type with a time.
    state: 'workout-form',
    workout: PREVIEW_WORKOUT.Several,
    act: openWorkoutForm,
    chosen: formTypeId(EXERCISE_TYPE.WeightReps),
    shows: [formTypeId(EXERCISE_TYPE.Cardio), EXERCISE_TEST_ID.Save],
    hides: [formTypeId(EXERCISE_TYPE.Time), WORKOUT_TEST_ID.AddSheet, LIBRARY_TEST_ID.Lookalike],
  },
  {
    state: 'workout-form-cardio',
    workout: PREVIEW_WORKOUT.Several,
    act: inOrder(openWorkoutForm, tap(formTypeId(EXERCISE_TYPE.Cardio))),
    chosen: formTypeId(EXERCISE_TYPE.Cardio),
    shows: [Units, `${Sets}-open-distance`],
    hides: [`${Sets}-open-timeSec`, `${Fields}-${CARDIO_FIELD.Time}`, TIMER],
  },
  {
    state: 'workout-form-lookalike',
    workout: PREVIEW_WORKOUT.Several,
    act: inOrder(openWorkoutForm, fill(EXERCISE_TEST_ID.Name, PREVIEW_NAME.InGroup)),
    shows: [LIBRARY_TEST_ID.Lookalike],
    text: PREVIEW_NAME.InGroup,
    hides: [formTypeId(EXERCISE_TYPE.Time)],
  },
  {
    // The exercise is the last one of the workout, open, and the message has no «Отменить».
    state: 'workout-created',
    workout: PREVIEW_WORKOUT.Several,
    act: inOrder(openWorkoutForm, tap(EXERCISE_TEST_ID.Save)),
    shows: [WORKOUT_TEST_ID.card(3), TOAST_TEST_ID],
    text: NEW_NAME,
    inside: [WORKOUT_TEST_ID.card(3), WORKOUT_TEST_ID.Set],
    hides: [EXERCISE_TEST_ID.Screen, PART_TEST_ID.action(TOAST_TEST_ID)],
  },
  {
    // «Возможно, это» puts the exercise found there instead.
    state: 'workout-found',
    workout: PREVIEW_WORKOUT.Several,
    act: inOrder(
      openWorkoutForm,
      fill(EXERCISE_TEST_ID.Name, PREVIEW_NAME.InGroup),
      tap(LIBRARY_TEST_ID.Lookalike),
    ),
    shows: [WORKOUT_TEST_ID.card(3), TOAST_TEST_ID],
    text: PREVIEW_NAME.InGroup,
    hides: [EXERCISE_TEST_ID.Screen, PART_TEST_ID.action(TOAST_TEST_ID)],
  },
];

/** What is captured: every tab as it opens, the library, the workout. */
const scenesIn = (language) => [
  ...TABS.filter((tab) => tab !== TAB.Library).map((tab) => ({
    tab,
    state: null,
    ...(tab === TAB.Today ? { expected: idleToday } : {}),
  })),
  ...[...libraryStates(FOUND_BY_SYNONYM[language], CATALOG_NAME[language]), ...formStates].map(
    (library) => ({
      tab: TAB.Library,
      state: library.state,
      workout: library.workout,
      act: library.act,
      expected: library,
    }),
  ),
  {
    tab: TAB.Today,
    state: 'running',
    workout: PREVIEW_WORKOUT.Several,
    expected: { shows: [WORKOUT_TEST_ID.Running], hides: [WORKOUT_TEST_ID.Start] },
  },
  // The screen that stands in for an app whose database is refused.
  ...Object.values(DATABASE_REFUSAL).map((database) => ({
    tab: TAB.Today,
    state: `database-${database}`,
    database,
    expected: { shows: [RUNTIME_FAILED_TEST_ID], hides: [tabScreenTestId(TAB.Today)] },
  })),
  ...workoutStates(CATALOG_NAME[language]).map((expected) => ({
    tab: TAB.Today,
    path: APP_ROUTES.workout(),
    state: expected.state,
    workout: expected.workout,
    act: expected.act,
    left: expected.left,
    expected,
  })),
];
const APART_MS = 1000;
const VIEWPORT = { width: 390, height: 844 };
const SETTLE_MS = 600;
const TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.png': 'image/png',
  '.ttf': 'font/ttf',
};

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i < 0 ? fallback : process.argv[i + 1];
};
const list = (name, all) => arg(name, null)?.split(',') ?? all;

const dist = resolve(arg('dist', join(MOBILE, 'dist', 'web')));
const out = resolve(arg('out', join(ROOT, 'docs', 'screenshots', 'previews')));
const locale = arg('locale', 'ru-RU');
const [language] = locale.split('-');
if (!LOCALES.includes(language)) {
  throw new Error(`--locale ${locale}: the app speaks ${LOCALES.join(', ')}`);
}
if (!Object.hasOwn(FOUND_BY_SYNONYM, language)) {
  throw new Error(`--locale ${locale}: FOUND_BY_SYNONYM has no search example in ${language}`);
}
if (!Object.hasOwn(CATALOG_NAME, language)) {
  throw new Error(`--locale ${locale}: CATALOG_NAME has no name in ${language}`);
}

const exportWeb = () => {
  const run = spawnSync('npx', ['expo', 'export', '-p', 'web', '--output-dir', dist], {
    cwd: MOBILE,
    stdio: 'inherit',
  });
  if (run.status !== 0) throw new Error('expo export -p web failed');
};

/** Static files of the export; any other path gets index.html (expo-router, single output). */
const serve = () =>
  new Promise((done) => {
    const server = createServer((req, res) => {
      const path = join(dist, decodeURIComponent(new URL(req.url, 'http://x').pathname));
      const file = existsSync(path) && statSync(path).isFile() ? path : join(dist, 'index.html');
      res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
      createReadStream(file).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => done(server));
  });

/** Throws unless the element is visible and shows text: a blank capture never passes. */
const expectText = async (page, testId, what) => {
  const element = page.locator(byTestId(testId)).first();
  await element.waitFor({ state: 'visible' });
  const text = (await element.innerText()).trim();
  if (text.length === 0) throw new Error(`${what}: ${testId} is on the page but shows no text`);
  return text;
};

/** Throws unless the page root says the preview's store holds what the URL asked for. */
const expectSelection = async (page, selection, what) => {
  const root = page.locator('html');
  for (const key of Object.values(PREVIEW_QUERY)) {
    const shown = await root.getAttribute(previewStateAttribute(key));
    if (shown !== selection[key]) {
      throw new Error(`${what}: the preview shows ${key} ${String(shown)}`);
    }
  }
};

/** Throws unless the screen is in the state the scene names, and in no other. */
const expectState = async (
  page,
  { chosen, shows, exists = [], labels = {}, inside, text, hides, inactive, active, scrollTo },
  what,
) => {
  if (chosen !== undefined) {
    const choice = page.locator(`${byTestId(chosen)}[aria-selected="true"]:visible`);
    await choice.waitFor({ state: 'visible' });
  }
  for (const testId of shows) {
    const shown = await expectText(page, testId, what);
    if (text !== undefined && shown.search(text) < 0) {
      throw new Error(`${what}: ${testId} does not show «${String(text)}»`);
    }
  }
  // Drawn, with no text of its own.
  for (const testId of exists) {
    if ((await page.locator(byTestId(testId)).count()) !== 1) {
      throw new Error(`${what}: ${testId} is not on the page`);
    }
  }
  // What a part says of itself, such as how many of its sets are done.
  for (const [testId, said] of Object.entries(labels)) {
    const label = (await page.locator(byTestId(testId)).getAttribute('aria-label')) ?? '';
    if (!said.test(label)) throw new Error(`${what}: ${testId} says «${label}»`);
  }
  if (inside !== undefined) {
    const [outer, inner] = inside;
    if ((await page.locator(`${byTestId(outer)} ${byTestId(inner)}:visible`).count()) !== 1) {
      throw new Error(`${what}: ${inner} is not in ${outer}`);
    }
  }
  for (const [testId, count] of [
    [inactive, 1],
    [active, 0],
  ]) {
    if (testId === undefined) continue;
    if ((await page.locator(`${byTestId(testId)}${INACTIVE}`).count()) !== count) {
      throw new Error(`${what}: ${testId} is ${count === 0 ? 'inactive' : 'active'}`);
    }
  }
  for (const start of hides) {
    const others = await page.locator(`[data-testid^="${start}"]:visible`).count();
    if (others > 0) throw new Error(`${what}: ${start} is on the page`);
  }
  if (scrollTo !== undefined) await page.locator(byTestId(scrollTo)).scrollIntoViewIfNeeded();
};

const capture = async (page, base, shot) => {
  const selection = previewSelection(shot.theme, shot.mode, shot.workout, shot.database);
  const search = previewSearch(selection);
  await page.goto(`${base}${shot.path ?? APP_ROUTES.tab(shot.tab)}${search}`);
  const what = `${shot.tab} ${shot.state ?? ''} ${search}`;
  await page.evaluate('document.fonts.ready');
  await shot.act?.(page);
  await page.waitForTimeout(SETTLE_MS);
  // Checked last, right before the capture: what the screenshot shows is what is checked.
  if (shot.expected === undefined) await expectText(page, tabScreenTestId(shot.tab), what);
  else await expectState(page, shot.expected, what);
  const { left = selection[PREVIEW_QUERY.Workout] } = shot;
  await expectSelection(page, { ...selection, [PREVIEW_QUERY.Workout]: left }, what);
  const state = shot.state === null ? '' : `-${shot.state}`;
  const file = join(out, `${shot.tab}-${shot.theme}-${shot.mode}${state}.png`);
  await page.screenshot({ path: file });
  return file;
};

/** A cold start opens "/": it must land on the first tab, never on an unmatched route. */
const checkStart = async (browser, base) => {
  const page = await browser.newPage({ viewport: VIEWPORT, locale });
  await page.goto(`${base}${APP_ROUTES.start()}`);
  await expectText(page, tabScreenTestId(FIRST_TAB), `start route ${APP_ROUTES.start()}`);
  process.stdout.write(`start route ${APP_ROUTES.start()} → ${page.url()}\n`);
  await page.close();
};

const main = async () => {
  if (!process.argv.includes('--skip-export')) exportWeb();
  const { chromium } = await import('playwright');
  mkdirSync(out, { recursive: true });
  const server = await serve();
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch();
  try {
    await checkStart(browser, base);
    for (const theme of list('themes', THEMES)) {
      for (const mode of list('modes', MODES)) {
        const context = await browser.newContext({
          viewport: VIEWPORT,
          locale,
          colorScheme: mode,
          // Nothing is captured half way: a mark is either there or gone.
          reducedMotion: 'reduce',
        });
        const shown = list('tabs', TABS);
        for (const scene of scenesIn(language).filter(({ tab }) => shown.includes(tab))) {
          const page = await context.newPage();
          process.stdout.write(`${await capture(page, base, { ...scene, theme, mode })}\n`);
          await page.close();
        }
        await context.close();
      }
    }
  } finally {
    await browser.close();
    server.close();
  }
};

main().catch((error) => {
  process.stderr.write(
    `${error instanceof Error ? (error.stack ?? error.message) : String(error)}\n`,
  );
  process.exit(1);
});
