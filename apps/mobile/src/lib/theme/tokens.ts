import type { ColorScheme, ThemeName } from '@tally/shared/model';

// The shape every theme file must fill (themes/*.ts). Adding a theme = one new file; the type
// refuses a missing field. Components read tokens only through useTheme().

export type Palette = {
  readonly background: string;
  readonly surface: string;
  readonly surfaceRaised: string;
  readonly text: string;
  readonly textSecondary: string;
  readonly accent: string;
  readonly onAccent: string;
  readonly accentSecondary: string;
  readonly success: string;
  readonly warning: string;
  readonly line: string;
};

export type FontFamilies = {
  /** Body text at 400/500/600/700: the postscript names registered by expo-font. */
  readonly regular: string;
  readonly medium: string;
  readonly semiBold: string;
  readonly bold: string;
  /** Large numbers (weight, reps, timer); equals `bold` when the theme has no number face. */
  readonly numbers: string;
};

export type Radii = { readonly card: number; readonly button: number; readonly chip: number };

export type ThemeTokens = {
  readonly name: ThemeName;
  readonly colors: Readonly<Record<ColorScheme, Palette>>;
  readonly fonts: FontFamilies;
  readonly radii: Radii;
};

/** Resolved theme handed to components: one palette, one font set. */
export type Theme = {
  readonly name: ThemeName;
  readonly scheme: ColorScheme;
  readonly colors: Palette;
  readonly fonts: FontFamilies;
  readonly radii: Radii;
  readonly spacing: typeof SPACING;
  readonly type: typeof TYPE_SCALE;
  readonly touch: typeof TOUCH;
};

// Numeric design values live here and nowhere else.
export const TOUCH = { minDp: 48, actionDp: 56 } as const;
export const SPACING = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 } as const;
export const TYPE_SCALE = {
  display: 44,
  number: 36,
  title: 24,
  body: 18,
  label: 15,
  caption: 13,
} as const;
/** WCAG AA for text; every palette is tested against it (contrast.test.ts). */
export const MIN_TEXT_CONTRAST = 4.5;
