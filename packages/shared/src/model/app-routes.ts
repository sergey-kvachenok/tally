// The only module that knows screen paths and the order of the tabs. UI links consume these
// builders, never literals. No imports but of types: scripts/screenshots.mjs reads this file directly.

import type { MuscleGroup } from './exercise-constants';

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

const tabPath = (tab: Tab): string => `/(tabs)/${tab}`;

export const APP_ROUTES = {
  /** "/": the start route; it redirects to FIRST_TAB. */
  start: (): string => '/',
  tab: tabPath,
  /** A muscle group of the library. */
  libraryGroup: (group: MuscleGroup): string => `${tabPath(TAB.Library)}/${group}`,
} as const;

/** The testID of a tab's screen root (the screenshot script waits for it). */
export const tabScreenTestId = (tab: Tab): string => `screen-${tab}`;

/**
 * The testIDs of what a screen says of the sync: the plaque of a refused change, its two buttons, the
 * line of the changes that wait (the screenshot script looks for them).
 */
export const SYNC_TEST_ID = {
  Refused: 'refused',
  RefusedRetry: 'refused-retry',
  RefusedDiscard: 'refused-discard',
  Unsent: 'unsent',
} as const;

/** The testIDs of the library (the screenshot script taps and reads them). */
export const LIBRARY_TEST_ID = {
  GroupScreen: 'screen-library-group',
  Search: 'library-search',
  NothingFound: 'library-nothing-found',
  type: (type: string): string => `library-type-${type}`,
  group: (group: MuscleGroup): string => `library-group-${group}`,
  exercise: (id: string): string => `library-exercise-${id}`,
} as const;
