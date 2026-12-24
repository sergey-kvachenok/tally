import {
  DEFAULT_THEME,
  THEME_MODE,
  THEME_NAME,
  type ThemeMode,
  type ThemeName,
} from '@tally/shared/model';

import {
  PREVIEW_QUERY,
  PREVIEW_SYNC,
  PREVIEW_WORKOUT,
  type PreviewSync,
  type PreviewWorkout,
} from './preview-query';

// Web screen previews (decisions/platform.md): the URL picks the theme, the mode, the
// state of the sync and the workout of any screen, e.g. /today?theme=clay&mode=dark&sync=refused. Never read on a phone.

export type PreviewParams = {
  readonly theme: ThemeName;
  readonly mode: ThemeMode;
  readonly sync: PreviewSync;
  readonly workout: PreviewWorkout;
};

const oneOf = <T extends string>(values: readonly T[], value: string | null, fallback: T): T =>
  values.find((v) => v === value) ?? fallback;

/** The preview's parameters from a query string; unknown values fall back to the defaults. */
export const parsePreviewParams = (search: string): PreviewParams => {
  const params = new URLSearchParams(search);
  return {
    theme: oneOf(Object.values(THEME_NAME), params.get(PREVIEW_QUERY.Theme), DEFAULT_THEME),
    mode: oneOf(Object.values(THEME_MODE), params.get(PREVIEW_QUERY.Mode), THEME_MODE.Light),
    sync: oneOf(Object.values(PREVIEW_SYNC), params.get(PREVIEW_QUERY.Sync), PREVIEW_SYNC.Sent),
    workout: oneOf(
      Object.values(PREVIEW_WORKOUT),
      params.get(PREVIEW_QUERY.Workout),
      PREVIEW_WORKOUT.None,
    ),
  };
};
