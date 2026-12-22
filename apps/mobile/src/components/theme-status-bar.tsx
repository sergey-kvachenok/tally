import { COLOR_SCHEME } from '@tally/shared/model';
import { StatusBar } from 'expo-status-bar';

import { useTheme } from '@/lib/theme/use-theme';

/** The status bar's icons read on the app's ground, which «Оформление» may set against the phone's. */
export const ThemeStatusBar = () => {
  const { theme } = useTheme();
  return <StatusBar style={theme.scheme === COLOR_SCHEME.Dark ? 'light' : 'dark'} />;
};
