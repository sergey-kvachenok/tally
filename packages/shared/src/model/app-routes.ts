// The only module that knows screen paths and the order of the tabs. UI links consume these
// builders, never literals. No imports but of types: scripts/screenshots.mjs reads this file directly.

import type { EXERCISE_TYPE, ExerciseType, MuscleGroup, SetTimerMode } from './exercise-constants';
import type { GroupKey } from './group';

export const TAB = {
  Today: 'today',
  Program: 'program',
  Library: 'library',
  Progress: 'progress',
  Settings: 'settings',
} as const;
export type Tab = (typeof TAB)[keyof typeof TAB];

/** The tab bar, left to right (requirements 1). */
export const TABS = [
  TAB.Today,
  TAB.Program,
  TAB.Library,
  TAB.Progress,
  TAB.Settings,
] as const satisfies readonly Tab[];

/** The tab a cold start and the start route ("/") open: the first of the tab bar. */
export const FIRST_TAB: Tab = TABS[0];

/** In the place of a muscle group: the exercises that have none, and are not cardio (requirements 4.1). */
export const WITHOUT_GROUP = 'none';
/**
 * The lists of the library the app names itself. Cardio is in no group, so it is listed under its type;
 * an own group is listed under its id.
 */
export type LibraryGroup = MuscleGroup | typeof EXERCISE_TYPE.Cardio | typeof WITHOUT_GROUP;

/** What the form of a new exercise opens with, and with what when it is for the running workout. */
type NewExerciseParams = { readonly name?: string; readonly group?: GroupKey };
type NewWorkoutExerciseParams = { readonly workoutId: string; readonly name: string };

const queryOf = (params: Readonly<Record<string, string | undefined>>): string => {
  const given = Object.entries(params).flatMap(([key, value]) =>
    value === undefined ? [] : [`${key}=${encodeURIComponent(value)}`],
  );
  return given.length === 0 ? '' : `?${given.join('&')}`;
};

const tabPath = (tab: Tab): string => `/(tabs)/${tab}`;

export const APP_ROUTES = {
  /** "/": the start route; it redirects to FIRST_TAB. */
  start: (): string => '/',
  tab: tabPath,
  /** A list of the library: a group of either kind, cardio, or the exercises without a group. */
  libraryGroup: (group: GroupKey): string => `${tabPath(TAB.Library)}/${group}`,
  archive: (): string => `${tabPath(TAB.Library)}/archive`,
  /** The form of an exercise, over the tabs: of a new one, and of one in the library: by the id
   * of an own one, the slug of a catalog one. */
  newExercise: (params: NewExerciseParams = {}): string => `/exercise/new${queryOf(params)}`,
  exercise: (id: string): string => `/exercise/${id}`,
  /** The running workout, over the tabs. */
  workout: (): string => '/workout',
  newWorkoutExercise: (params: NewWorkoutExerciseParams): string =>
    `/workout/new-exercise${queryOf(params)}`,
} as const;

/** The testID of a tab's screen root (the screenshot script waits for it). */
export const tabScreenTestId = (tab: Tab): string => `screen-${tab}`;
/** The testID of a tab's button in the bar. */
export const tabTestId = (tab: Tab): string => `tab-${tab}`;

/** How the testIDs of the library's lists begin: all of a kind are found by it. */
export const LIBRARY_TEST_ID_PREFIX = {
  Type: 'library-type-',
  Group: 'library-group-',
  Exercise: 'library-exercise-',
  ArchivedGroup: 'library-archived-group-',
} as const;

/** The testIDs of the library (the screenshot script taps and reads them). */
export const LIBRARY_TEST_ID = {
  GroupScreen: 'screen-library-group',
  /** The mode «Порядок» of the main screen. */
  OrderScreen: 'screen-library-order',
  Search: 'library-search',
  NothingFound: 'library-nothing-found',
  /** «Создать «…»» under the search, and the line of the exercises without a group. */
  Create: 'library-create',
  /** «Возможно, это: …» under the name of a new exercise. */
  Lookalike: 'library-lookalike',
  WithoutGroup: 'library-without-group',
  /** «⋯» of the main screen or of a group, and its lines. */
  Menu: 'library-menu',
  OpenOrder: 'library-menu-order',
  OpenArchive: 'library-menu-archive',
  Rename: 'library-menu-rename',
  ToArchive: 'library-menu-to-archive',
  ArchiveSheet: 'library-archive-sheet',
  ArchiveScreen: 'screen-library-archive',
  ArchiveEmpty: 'library-archive-empty',
  /** Why a group is only looked at, and the button that brings it back. */
  GroupArchived: 'library-group-archived',
  ReturnGroup: 'library-return-group',
  /** «+ Группа», and the sheet with the name of a group: a new one, or one that is renamed. */
  NewGroup: 'library-new-group',
  GroupSheet: 'library-name-sheet',
  GroupName: 'library-name-sheet-field',
  /** A type of the filter; null is «Все». */
  type: (type: ExerciseType | null): string => `${LIBRARY_TEST_ID_PREFIX.Type}${type ?? 'all'}`,
  group: (group: GroupKey): string => `${LIBRARY_TEST_ID_PREFIX.Group}${group}`,
  exercise: (id: string): string => `${LIBRARY_TEST_ID_PREFIX.Exercise}${id}`,
  /** The rows of the archive end with a button each. */
  archivedGroup: (group: GroupKey): string => `${LIBRARY_TEST_ID_PREFIX.ArchivedGroup}${group}`,
  returnGroup: (group: GroupKey): string => `library-return-group-${group}`,
  returnExercise: (id: string): string => `library-return-exercise-${id}`,
} as const;

/** The testIDs of an exercise's form (the screenshot script taps and reads them). */
export const EXERCISE_TEST_ID = {
  Screen: 'screen-exercise',
  Name: 'exercise-name',
  /** The chips of «Что записывать». */
  Fields: 'exercise-fields',
  Units: 'exercise-units',
  Sets: 'exercise-sets',
  Rest: 'exercise-rest',
  WeightStep: 'exercise-weight-step',
  Equipment: 'exercise-equipment',
  Note: 'exercise-note',
  Save: 'exercise-save',
  /** «История и прогресс». */
  History: 'exercise-history',
  Reset: 'exercise-reset',
  /** «Удалить упражнение» with its sheet, or «Убрать в архив». */
  Delete: 'exercise-delete',
  DeleteSheet: 'exercise-delete-sheet',
  Archive: 'exercise-archive',
  /** Of an exercise in the archive: why it is only looked at, and the button that brings it back. */
  Archived: 'exercise-in-archive',
  Return: 'exercise-return',
  type: (type: ExerciseType): string => `exercise-type-${type}`,
  timer: (mode: SetTimerMode): string => `exercise-timer-${mode}`,
  group: (group: GroupKey): string => `exercise-group-${group}`,
} as const;

/** The testIDs of «Сегодня» without a program and of the running workout (the screenshot script taps and reads them). */
export const WORKOUT_TEST_ID = {
  Start: 'workout-start',
  /** The card of the running workout on «Сегодня». */
  Running: 'workout-running',
  Screen: 'screen-workout',
  Clock: 'workout-clock',
  /** «Добавьте первое упражнение.» */
  Empty: 'workout-empty',
  Add: 'workout-add',
  /** Under it: «Завершить тренировку» with its sheet, or, with no set done, «Отменить тренировку». */
  Finish: 'workout-finish',
  FinishSheet: 'workout-finish-sheet',
  Cancel: 'workout-cancel',
  AddSheet: 'workout-add-sheet',
  AddSearch: 'workout-add-search',
  NothingFound: 'workout-add-nothing-found',
  /** «Создать «…»» under what the search found. */
  Create: 'workout-add-create',
  FoldAll: 'workout-add-fold-all',
  /** The open set of the open exercise, its «Готово» or «Сохранить», its
   * weight step, and the reminder of a begun one with its button. */
  Set: 'workout-set',
  Complete: 'workout-complete',
  WeightStep: 'workout-weight-step',
  Begun: 'workout-begun',
  OpenBegun: 'workout-begun-open',
  /** The line of all sets under the open one, and the edges of the sets before it and after it. */
  Line: 'workout-sets',
  PagesBefore: 'workout-pages-before',
  PagesAfter: 'workout-pages-after',
  /** «Прошлый раз» over the spread sets. */
  LastTime: 'workout-last-time',
  /** The sets of the open exercise spread out, a row each. */
  Rows: 'workout-rows',
  /** An exercise by its place in the workout. */
  card: (place: number): string => `workout-card-${place}`,
  /** A group of the sheet, and an exercise in it. */
  group: (group: GroupKey): string => `workout-add-group-${group}`,
  offered: (id: string): string => `workout-add-exercise-${id}`,
} as const;
