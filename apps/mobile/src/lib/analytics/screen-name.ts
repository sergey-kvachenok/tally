import { APP_ROUTES, TABS } from '@tally/shared/model';

// Screen names for ui_events come from the route builders, never from literals: a screen
// is the first non-group segment of its path (`/(tabs)/today` → today, `/workout/:id` →
// workout).

const GROUP_SEGMENT = /^\(.*\)$/;

const segmentsOf = (path: string): readonly string[] =>
  path.split('/').filter((segment) => segment !== '' && !GROUP_SEGMENT.test(segment));

const rootOf = (path: string): string => segmentsOf(path)[0] ?? '';

/** Every screen name the app can report. */
export const SCREEN_NAMES: ReadonlySet<string> = new Set([
  ...TABS.map((tab) => rootOf(APP_ROUTES.tab(tab))),
  rootOf(APP_ROUTES.workout('')),
  rootOf(APP_ROUTES.template('')),
  rootOf(APP_ROUTES.settings()),
]);

/** The screen name of an expo-router pathname, or null for a route the builders do not know. */
export const screenNameOf = (pathname: string): string | null => {
  const root = rootOf(pathname);
  return SCREEN_NAMES.has(root) ? root : null;
};
