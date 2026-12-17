import {
  DEFAULT_THEME,
  THEME_MODE,
  THEME_NAME,
  type ThemeMode,
  type ThemeName,
} from '@tally/shared/model';

import { PREVIEW_SCENARIO, type PreviewScenario } from './preview-scenario';

// Web screen previews (decisions/platform.md): the URL picks the scenario, the theme and the
// mode of any screen, e.g. /today?s=unsaved&theme=clay&mode=dark. Never read on a phone.

export type PreviewParams = {
  readonly scenario: PreviewScenario;
  readonly theme: ThemeName;
  readonly mode: ThemeMode;
};

const oneOf = <T extends string>(values: readonly T[], value: string | null, fallback: T): T =>
  values.find((v) => v === value) ?? fallback;

/** The preview's parameters from a query string; unknown values fall back to the defaults. */
export const parsePreviewParams = (search: string): PreviewParams => {
  const params = new URLSearchParams(search);
  return {
    scenario: oneOf(Object.values(PREVIEW_SCENARIO), params.get('s'), PREVIEW_SCENARIO.Base),
    theme: oneOf(Object.values(THEME_NAME), params.get('theme'), DEFAULT_THEME),
    mode: oneOf(Object.values(THEME_MODE), params.get('mode'), THEME_MODE.Light),
  };
};
