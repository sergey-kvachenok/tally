import { THEME_NAME } from '@tally/shared/model';

import type { ThemeTokens } from '../tokens';

// Clay: warm, calm, "paper and wood" (design canvas, direction A).
export const clay: ThemeTokens = {
  name: THEME_NAME.Clay,
  colors: {
    light: {
      background: '#FAF6EE',
      surface: '#F1EADC',
      surfaceRaised: '#E7DECB',
      text: '#201A12',
      textSecondary: '#6B5F4C',
      accent: '#A3580A',
      onAccent: '#FFFFFF',
      onAccentIcon: '#FFFFFF',
      accentSecondary: '#3F6B4E',
      success: '#3F6B4E',
      warning: '#9A3B1B',
      line: '#DCD2BF',
      toast: '#201A12',
      onToast: '#FAF6EE',
      toastAction: '#F2B36B',
      scrim: '#201A1259',
    },
    dark: {
      background: '#17120D',
      surface: '#231C14',
      surfaceRaised: '#2F261B',
      text: '#F3ECE0',
      textSecondary: '#B5A78F',
      accent: '#E59A4A',
      onAccent: '#201A12',
      onAccentIcon: '#201A12',
      accentSecondary: '#8FC4A1',
      success: '#8FC4A1',
      warning: '#F08A6A',
      line: '#3A3023',
      toast: '#3A2F22',
      onToast: '#F3ECE0',
      toastAction: '#F2B36B',
      scrim: '#00000099',
    },
  },
  fonts: {
    regular: 'Manrope_500Medium',
    medium: 'Manrope_500Medium',
    semiBold: 'Manrope_600SemiBold',
    bold: 'Manrope_700Bold',
    heading: 'Manrope_700Bold',
    numbers: 'Manrope_800ExtraBold',
  },
  radii: { card: 24, button: 28, control: 28, chip: 20 },
};
