import { THEME_NAME, type ThemeName } from '@tally/shared/model';

import type { ThemeTokens } from '../tokens';
import { chalk } from './chalk';
import { clay } from './clay';
import { night } from './night';
import { steel } from './steel';

/** Registry keyed by ThemeName: a new theme is a new file plus one line here. */
export const THEMES: Readonly<Record<ThemeName, ThemeTokens>> = {
  chalk,
  clay,
  steel,
  night,
};

/** The themes whose colours are approved (requirements 8 «Тема»); the others cannot be chosen yet. */
const READY_THEMES: readonly ThemeName[] = [THEME_NAME.Chalk];

export const isThemeReady = (theme: ThemeName): boolean => READY_THEMES.includes(theme);
