import {
  type ColorScheme,
  DEFAULT_THEME,
  DEFAULT_THEME_MODE,
  THEME_MODE,
  type ThemeMode,
  type ThemeName,
} from '@tally/shared/model';
import { createContext, type ReactNode, useMemo, useState } from 'react';
import { useColorScheme } from 'react-native';

import { THEMES } from './themes';
import { SPACING, type Theme, TOUCH, TYPE_SCALE } from './tokens';

export type ThemeSelection = { readonly theme: ThemeName; readonly mode: ThemeMode };

export type ThemeContextValue = {
  readonly theme: Theme;
  readonly selection: ThemeSelection;
  readonly setSelection: (next: ThemeSelection) => void;
};

export const ThemeContext = createContext<ThemeContextValue | null>(null);

const resolveScheme = (mode: ThemeMode, system: ColorScheme): ColorScheme =>
  mode === THEME_MODE.System ? system : mode;

export const resolveTheme = (selection: ThemeSelection, system: ColorScheme): Theme => {
  const tokens = THEMES[selection.theme];
  const scheme = resolveScheme(selection.mode, system);
  return {
    name: tokens.name,
    scheme,
    colors: tokens.colors[scheme],
    fonts: tokens.fonts,
    radii: tokens.radii,
    spacing: SPACING,
    type: TYPE_SCALE,
    touch: TOUCH,
  };
};

const DEFAULT_SELECTION: ThemeSelection = { theme: DEFAULT_THEME, mode: DEFAULT_THEME_MODE };

type Props = { readonly children: ReactNode; readonly initial?: ThemeSelection };

// Selection lives in state for S0; user_settings.theme / theme_mode feed it from S2.
export const ThemeProvider = ({ children, initial = DEFAULT_SELECTION }: Props) => {
  const [selection, setSelection] = useState<ThemeSelection>(initial);
  const system: ColorScheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  const value = useMemo<ThemeContextValue>(
    () => ({ theme: resolveTheme(selection, system), selection, setSelection }),
    [selection, system],
  );
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};
