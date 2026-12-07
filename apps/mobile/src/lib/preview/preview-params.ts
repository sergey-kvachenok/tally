import {
  DEFAULT_THEME,
  THEME_MODE,
  THEME_NAME,
  type ThemeMode,
  type ThemeName,
} from '@tally/shared/model';

// Web screen previews (decisions/platform.md): the URL picks the fixture scenario, the theme
// and the mode, e.g. /workout/preview?s=done&theme=clay&mode=dark. Never read on a phone.

export const PREVIEW_SCENARIO = {
  Feed: 'feed',
  Done: 'done',
  Skipped: 'skipped',
  Search: 'search',
  Toast: 'toast',
  Timed: 'timed',
  Step: 'step',
  Menu: 'menu',
  Offline: 'offline',
  /** Two actions a rule refused: the sync banner with "Try again" and "Discard". */
  Unsaved: 'unsaved',
} as const;
export type PreviewScenario = (typeof PREVIEW_SCENARIO)[keyof typeof PREVIEW_SCENARIO];

export type PreviewParams = {
  readonly scenario: PreviewScenario;
  readonly theme: ThemeName;
  readonly mode: ThemeMode;
  /** Text typed into the search sheet of the "search" scenario. */
  readonly query: string;
};

const oneOf = <T extends string>(values: readonly T[], value: string | null, fallback: T): T =>
  values.find((v) => v === value) ?? fallback;

/** The preview's parameters from a query string; unknown values fall back to the defaults. */
export const parsePreviewParams = (search: string): PreviewParams => {
  const params = new URLSearchParams(search);
  return {
    scenario: oneOf(Object.values(PREVIEW_SCENARIO), params.get('s'), PREVIEW_SCENARIO.Feed),
    theme: oneOf(Object.values(THEME_NAME), params.get('theme'), DEFAULT_THEME),
    mode: oneOf(Object.values(THEME_MODE), params.get('mode'), THEME_MODE.Light),
    query: params.get('q') ?? '',
  };
};
