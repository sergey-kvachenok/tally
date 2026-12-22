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
  /** The icon of a chosen thing, on `accent` (requirements 10). */
  readonly onAccentIcon: string;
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

type FontFamilies = {
  /** Body text at 400/500/600/700: the postscript names registered by expo-font. */
  readonly regular: string;
  readonly medium: string;
  readonly semiBold: string;
  readonly bold: string;
  /** Screen titles; equals `bold` when the theme has no heading face. */
  readonly heading: string;
  /** Large numbers (weight, reps, timer); equals `bold` when the theme has no number face. */
  readonly numbers: string;
};

type Radii = {
  readonly card: number;
  readonly button: number;
  /** A square control inside a card (the − and + of a stepper). */
  readonly control: number;
  readonly chip: number;
};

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
  readonly maxFontScale: typeof MAX_FONT_SCALE;
};

// Numeric design values live here and nowhere else.
export const TOUCH = { minDp: 48, actionDp: 56 } as const;
export const SPACING = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 } as const;
/** A text style: font size (dp), line height as a share of it, letter spacing in shares (em). */
type TextStyleToken = { readonly size: number; readonly line: number; readonly tracking: number };
export const TYPE_SCALE = {
  title: { size: 26, line: 1.1, tracking: -0.01 },
  /** A number the user changes, in its field. */
  number: { size: 22, line: 1.3, tracking: 0 },
  /** The label of a screen's main button. */
  action: { size: 17, line: 1.3, tracking: 0 },
  /** The label of an outlined button. */
  outlined: { size: 16, line: 1.3, tracking: 0 },
  body: { size: 15, line: 1.3, tracking: 0 },
  caption: { size: 13, line: 1.3, tracking: 0 },
  /** The text of a notice and of its small buttons. */
  notice: { size: 13, line: 1.35, tracking: 0 },
  /** The upper-case name of a section. */
  overline: { size: 12, line: 1.3, tracking: 0.06 },
  tab: { size: 11, line: 1.3, tracking: 0 },
} as const satisfies Readonly<Record<string, TextStyleToken>>;
/** Fixed sizes of layout pieces (dp), measured on the prototype. */
export const LAYOUT = {
  hairline: 1,
  /** The visible border of cards, chips and controls (requirements 10). */
  border: 1.5,
  header: { top: 22, right: 16, bottom: 10, left: 20 },
  /** What scrolls under the header; `gap` separates its sections. */
  content: { top: 6, side: 32, bottom: 44, gap: 22 },
  /** A bordered group of rows under its section's name. */
  group: { side: 12, labelGap: 8 },
  row: { minHeight: 64, gap: 8, openPadding: 12 },
  chip: { height: 36, side: 10, gap: 4 },
  /** The chip of a folded row: the value, then the arrow. */
  foldChip: { left: 12, right: 8, gap: 4 },
  stepper: { button: 46, field: 86, gap: 8 },
  /** An icon that acts alone, one beside a value, one that begins a line of small text. */
  icon: { size: { alone: 22, value: 16, line: 15 }, stroke: 2 },
  /** Small text that is not in a card: between its paragraphs, between an icon and its line. */
  note: { gap: 10, iconGap: 6 },
  /**
   * A raised box that says something is wrong, with small buttons for what to do about it. `top` and
   * `bottom` are around one that begins a screen; in a section the section's gaps hold.
   */
  notice: {
    top: 8,
    bottom: 10,
    side: 12,
    padding: 10,
    radius: 12,
    gap: 8,
    iconTop: 1,
    actions: { top: 8, gap: 8, side: 10, padding: 6 },
    reasonTop: 6,
  },
  /** A bordered button across the screen; `reasonGap` is above the reason it is inactive. */
  outlinedButton: { minHeight: 52, reasonGap: 8 },
  tabBar: { minHeight: 70, bottom: 4, gap: 4, pill: { width: 52, height: 30 } },
  toast: {
    side: 14,
    /** Between the toast and the tab bar under it. */
    aboveTabBar: 14,
    minHeight: 52,
    left: 16,
    right: 8,
    padding: 6,
    gap: 8,
    actionPadding: 8,
  },
} as const;
/**
 * How far the system font size may grow a label whose place cannot grow with it: the longest tab
 * name still fits a fifth of a 360 dp wide phone.
 */
export const MAX_FONT_SCALE = { tab: 1.08 } as const;
/** Opacity of pressed and of inactive controls. */
export const OPACITY = { pressed: 0.85, inactive: 0.4 } as const;
/** WCAG AA for text; every palette is tested against it (contrast.test.ts). */
export const MIN_TEXT_CONTRAST = 4.5;
