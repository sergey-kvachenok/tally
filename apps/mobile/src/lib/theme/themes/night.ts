import { THEME_NAME } from '@tally/shared/model';

import type { ThemeTokens } from '../tokens';

// Night: deep surfaces, electric blue, for evening sessions and OLED (design canvas, D).
// Dark is the primary variant; light is the passport's "#F4F6FA / #FFFFFF" pair.
export const night: ThemeTokens = {
  name: THEME_NAME.Night,
  colors: {
    light: {
      background: '#F4F6FA',
      surface: '#FFFFFF',
      surfaceRaised: '#E6EAF2',
      text: '#0B0E14',
      textSecondary: '#4F5A6E',
      accent: '#1F5FD6',
      onAccent: '#FFFFFF',
      onAccentIcon: '#FFFFFF',
      accentSecondary: '#C8432F',
      onAccentSecondary: '#FFFFFF',
      success: '#1B7A4E',
      warning: '#C8432F',
      line: '#CCD3DF',
      figure: '#CCD3DF',
      figureMark: '#C8432F',
      figureEdge: '#0B0E14',
      toast: '#0B0E14',
      onToast: '#FFFFFF',
      toastAction: '#8FB6FF',
      scrim: '#0B0E1459',
    },
    dark: {
      background: '#0B0E14',
      surface: '#151A24',
      surfaceRaised: '#202735',
      text: '#F2F5FA',
      textSecondary: '#A3ADBF',
      accent: '#5B9BFF',
      onAccent: '#0B0E14',
      onAccentIcon: '#0B0E14',
      accentSecondary: '#FF7A66',
      onAccentSecondary: '#0B0E14',
      success: '#4FD6A0',
      warning: '#FF7A66',
      line: '#2C3443',
      figure: '#2C3443',
      figureMark: '#FF7A66',
      figureEdge: '#FF7A66',
      toast: '#27303F',
      onToast: '#F2F5FA',
      toastAction: '#A9C6FF',
      scrim: '#00000099',
    },
  },
  fonts: {
    regular: 'GolosText_400Regular',
    medium: 'GolosText_500Medium',
    semiBold: 'GolosText_600SemiBold',
    bold: 'GolosText_700Bold',
    heading: 'GolosText_700Bold',
    numbers: 'Unbounded_700Bold',
  },
  radii: { card: 16, tile: 20, button: 14, control: 14, chip: 10 },
};
