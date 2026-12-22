import { THEME_NAME } from '@tally/shared/model';

import type { ThemeTokens } from '../tokens';

// Chalk: monochrome with one acid hit (design canvas, direction C). Default theme.
export const chalk: ThemeTokens = {
  name: THEME_NAME.Chalk,
  colors: {
    light: {
      background: '#FFFFFF',
      surface: '#F3F3F1',
      surfaceRaised: '#E8E8E4',
      text: '#0B0B0B',
      textSecondary: '#5E5E5A',
      accent: '#0B0B0B',
      onAccent: '#FFFFFF',
      onAccentIcon: '#D4FF3F',
      accentSecondary: '#D4FF3F',
      success: '#2E7D32',
      warning: '#C8321E',
      line: '#DADAD5',
      toast: '#0B0B0B',
      onToast: '#FFFFFF',
      toastAction: '#D4FF3F',
      scrim: '#0B0B0B59',
    },
    dark: {
      background: '#0B0B0B',
      surface: '#1A1A18',
      surfaceRaised: '#262624',
      text: '#F4F4F1',
      textSecondary: '#A8A8A2',
      accent: '#F4F4F1',
      onAccent: '#0B0B0B',
      onAccentIcon: '#0B0B0B',
      accentSecondary: '#D4FF3F',
      success: '#7BD389',
      warning: '#FF7A66',
      line: '#33332F',
      toast: '#2E2E2B',
      onToast: '#F4F4F1',
      toastAction: '#D4FF3F',
      scrim: '#00000099',
    },
  },
  fonts: {
    regular: 'Onest_500Medium',
    medium: 'Onest_500Medium',
    semiBold: 'Onest_600SemiBold',
    bold: 'Onest_700Bold',
    heading: 'Unbounded_700Bold',
    numbers: 'Unbounded_700Bold',
  },
  radii: { card: 16, button: 16, control: 12, chip: 999 },
};
