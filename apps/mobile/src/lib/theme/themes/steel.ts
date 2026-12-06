import { THEME_NAME } from '@tally/shared/model';

import type { ThemeTokens } from '../tokens';

// Steel: engineering, precise, "instrument panel" (design canvas, direction B).
export const steel: ThemeTokens = {
  name: THEME_NAME.Steel,
  colors: {
    light: {
      background: '#EEF1F5',
      surface: '#FFFFFF',
      surfaceRaised: '#E2E7EE',
      text: '#0F1729',
      textSecondary: '#4C5A70',
      accent: '#1F4FD1',
      onAccent: '#FFFFFF',
      accentSecondary: '#3A4A60',
      success: '#1F7A4D',
      warning: '#B4321E',
      line: '#C9D1DC',
    },
    dark: {
      background: '#0C1220',
      surface: '#151D2E',
      surfaceRaised: '#202A3D',
      text: '#E6EBF3',
      textSecondary: '#A2AEC2',
      accent: '#7FA3FF',
      onAccent: '#0C1220',
      accentSecondary: '#A2AEC2',
      success: '#5FD39A',
      warning: '#FF8A74',
      line: '#2A3447',
    },
  },
  fonts: {
    regular: 'IBMPlexSans_400Regular',
    medium: 'IBMPlexSans_500Medium',
    semiBold: 'IBMPlexSans_600SemiBold',
    bold: 'IBMPlexSans_700Bold',
    numbers: 'IBMPlexMono_700Bold',
  },
  radii: { card: 6, button: 6, chip: 4 },
};
