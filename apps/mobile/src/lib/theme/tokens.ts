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
  /** The "Undo" toast: its ground, its text and its action (an inverse surface). */
  readonly toast: string;
  readonly onToast: string;
  readonly toastAction: string;
  /** Dims the screen under a bottom sheet (with alpha). */
  readonly scrim: string;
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
  readonly layout: typeof LAYOUT;
  readonly opacity: typeof OPACITY;
  readonly motion: typeof MOTION;
  readonly gesture: typeof GESTURE;
};

// Numeric design values live here and nowhere else.
export const TOUCH = { minDp: 48, actionDp: 56 } as const;
export const SPACING = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 } as const;
export const TYPE_SCALE = {
  display: 44,
  number: 36,
  /** A long number (102,5 · 220,46) in the same place. */
  numberCompact: 28,
  title: 24,
  body: 18,
  label: 15,
  caption: 13,
} as const;
/** Fixed sizes of layout pieces (dp). */
export const LAYOUT = {
  hairline: 1,
  focusLine: 2,
  rowHeight: 48,
  setNumberWidth: 44,
  checkWidth: 64,
  sheetGrip: { width: 40, height: 4 },
  sheetMaxShare: 0.9,
  dragHandleWidth: 40,
  swipeActionWidth: 120,
  cloud: { width: 26, height: 18, stroke: 2 },
  checkMark: { width: 22, height: 12, stroke: 3 },
  checkMarkSmall: { width: 12, height: 6, stroke: 2 },
  grip: { dot: 4, gap: 4 },
  /** Drawn icons (▶, ✕, trash, ⋯, ‹): box and stroke. */
  icon: { size: 22, stroke: 2.5, dot: 5 },
} as const;
/** Durations of the few movements (0 under reduced motion). */
export const MOTION = { quickMs: 150, settleMs: 250 } as const;
/** Gesture thresholds: a horizontal swipe starts past `slop` and twice as wide as tall. */
export const GESTURE = { slop: 8, horizontalRatio: 2 } as const;
/** Opacity of pressed controls, skipped cards and dimmed values. */
export const OPACITY = { pressed: 0.85, skipped: 0.6, placeholder: 0.45 } as const;
/** WCAG AA for text; every palette is tested against it (contrast.test.ts). */
export const MIN_TEXT_CONTRAST = 4.5;
