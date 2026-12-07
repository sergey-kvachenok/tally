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

import { selectSettings } from '../store/selectors';
import { useAppStore } from '../store/use-app-store';
import { THEMES } from './themes';
import { GESTURE, LAYOUT, MOTION, OPACITY, SPACING, type Theme, TOUCH, TYPE_SCALE } from './tokens';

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
    layout: LAYOUT,
    opacity: OPACITY,
    motion: MOTION,
    gesture: GESTURE,
  };
};

const DEFAULT_SELECTION: ThemeSelection = { theme: DEFAULT_THEME, mode: DEFAULT_THEME_MODE };

type Props = { readonly children: ReactNode; readonly initial?: ThemeSelection };

// user_settings.theme / theme_mode decide once the settings row is in the store; until then
// (first launch, tests) the local selection does.
export const ThemeProvider = ({ children, initial = DEFAULT_SELECTION }: Props) => {
  const [local, setSelection] = useState<ThemeSelection>(initial);
  const settings = useAppStore(selectSettings);
  const theme = settings?.theme;
  const mode = settings?.themeMode;
  const selection = useMemo<ThemeSelection>(
    () => (theme === undefined || mode === undefined ? local : { theme, mode }),
    [local, theme, mode],
  );
  const system: ColorScheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  const value = useMemo<ThemeContextValue>(
    () => ({ theme: resolveTheme(selection, system), selection, setSelection }),
    [selection, system],
  );
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};
