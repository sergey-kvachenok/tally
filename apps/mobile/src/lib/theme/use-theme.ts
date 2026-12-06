import { useContext } from 'react';

import { ThemeContext, type ThemeContextValue } from './theme-provider';

/** The only source of colours, fonts and sizes inside components. */
export const useTheme = (): ThemeContextValue => {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme() needs <ThemeProvider> above it');
  return ctx;
};
