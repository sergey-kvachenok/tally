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
  /** Text on `accentSecondary`. */
  readonly onAccentSecondary: string;
  readonly success: string;
  readonly warning: string;
  /** Text on `warning`: the button of an action that cannot be put back. */
  readonly onWarning: string;
  readonly line: string;
  /** The body figure of a muscle group: the body, its marked part and the edge of that part. */
  readonly figure: string;
  readonly figureMark: string;
  readonly figureEdge: string;
  /** The "Undo" toast: its ground, its text and its action (an inverse surface). */
  readonly toast: string;
  readonly onToast: string;
  readonly toastAction: string;
  /** Dims the screen under a bottom sheet (with alpha). */
  readonly scrim: string;
  /** Under what is lifted off the screen (with alpha). */
  readonly shadow: string;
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
  /** A tile of a grid. */
  readonly tile: number;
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
  /** The question of a sheet, and what it says under it. */
  sheetTitle: { size: 18, line: 1.25, tracking: 0 },
  sheetLine: { size: 15, line: 1.35, tracking: 0 },
  /** The title of a screen opened from another one. */
  innerTitle: { size: 21, line: 1.15, tracking: 0 },
  /** A number the user changes, in its field. */
  number: { size: 22, line: 1.3, tracking: 0 },
  /** The label of a screen's main button. */
  action: { size: 17, line: 1.3, tracking: 0 },
  /** The label of an outlined button. */
  outlined: { size: 16, line: 1.3, tracking: 0 },
  /** The text typed into a form: a name that is its title, and a note. */
  fieldTitle: { size: 19, line: 1.3, tracking: 0 },
  fieldNote: { size: 16, line: 1.4, tracking: 0 },
  /** The numbers of a set in the list, and the names over their columns. */
  setNumber: { size: 19, line: 1.3, tracking: 0 },
  column: { size: 12, line: 1.3, tracking: 0 },
  /** The label of a small switch, and the value beside a section's name. */
  small: { size: 14, line: 1.3, tracking: 0 },
  /** The text typed into a search field. */
  search: { size: 17, line: 1.3, tracking: 0 },
  /** The name of a list's row. */
  item: { size: 16, line: 1.3, tracking: 0 },
  body: { size: 15, line: 1.3, tracking: 0 },
  caption: { size: 13, line: 1.3, tracking: 0 },
  /** The text of a notice and of its small buttons. */
  notice: { size: 13, line: 1.35, tracking: 0 },
  /** The upper-case name of a section. */
  overline: { size: 12, line: 1.3, tracking: 0.06 },
  /** The name of the running workout, of an open exercise in it, and the label of «done». */
  running: { size: 26, line: 1.1, tracking: 0 },
  openCard: { size: 18, line: 1.2, tracking: 0 },
  mark: { size: 18, line: 1.3, tracking: 0 },
  /** All sets of an exercise in one line. */
  setLine: { size: 12, line: 1.3, tracking: 0 },
  /** The name on a tile, and the number in its corner. */
  tile: { size: 13.5, line: 1.15, tracking: 0 },
  tileCorner: { size: 12, line: 1.25, tracking: 0 },
  /** The label under the icon of a segment. */
  segment: { size: 12, line: 1.3, tracking: 0 },
  tab: { size: 11, line: 1.3, tracking: 0 },
  /** The letters in the place of a picture, by its size. */
  lettersRow: { size: 11, line: 1.25, tracking: 0 },
  lettersChoice: { size: 12, line: 1.25, tracking: 0 },
  lettersTile: { size: 17, line: 1.25, tracking: 0 },
  lettersHead: { size: 20, line: 1.25, tracking: 0 },
} as const satisfies Readonly<Record<string, TextStyleToken>>;
/** Fixed sizes of layout pieces (dp), measured on the prototype. */
export const LAYOUT = {
  hairline: 1,
  /** The visible border of cards, chips and controls, one everywhere (requirements 10). */
  border: 1,
  /** Of a title that is typed and of a chosen picture; what is over `border` grows inwards. */
  strongBorder: 2,
  header: { top: 22, right: 16, bottom: 10, left: 20, backLeft: 8, gap: 6 },
  /** What scrolls under the header; `gap` separates its sections. */
  content: { top: 6, side: 32, bottom: 44, gap: 22 },
  /** A bordered group of rows under its section's name. */
  group: { side: 12, labelGap: 8 },
  /** Between two cards of a section, and what a hint under them keeps free below it. */
  card: { gap: 10, hintBottom: 13 },
  /**
   * `labelOver`: how far the first word of a label may run over the label's edge, into the gap before the
   * control, with the space after it. «Дистанция,» needs it on a phone 390 wide.
   */
  row: { minHeight: 64, gap: 8, labelOver: 14, openPadding: 12 },
  /** A chip in a row of a card, and one that stands in a section by itself. */
  chip: {
    iconGap: 4,
    row: { height: 36, side: 10, gap: 4 },
    section: { height: 40, side: 14, gap: 6 },
  },
  /** The field a chip turns into, for a number and for a name. */
  chipField: { narrow: 72, wide: 140 },
  /** A switch of a few short names beside a section's name. */
  switch: { padding: 2, radius: 12, option: { height: 36, minWidth: 42, side: 8, radius: 9 } },
  /** The chip of a folded row: the value, then the arrow. */
  foldChip: { left: 12, right: 8, gap: 4 },
  /** `labelLeast`: the least width a label has beside the buttons. */
  stepper: { button: 46, field: 86, gap: 8, labelLeast: 75 },
  /**
   * An icon that acts alone, one in a box, one that ends a row, one beside a value, one that begins a line of small text, one in a chip, one in small text; `mark`:
   * the sign of a thing done, on its button; `inRow`: the same in a row. `strokes`: a stroke of its own.
   */
  icon: {
    size: {
      alone: 22,
      boxed: 20,
      end: 18,
      value: 16,
      line: 15,
      chip: 14,
      inText: 11,
      mark: 24,
      inRow: 15,
    },
    stroke: 2,
    strokes: { inText: 3, mark: 2.8, inRow: 2.6 },
  },
  /** A round button that is an icon alone, on a screen and inside a field, where it is its whole touch zone. */
  iconButton: { alone: 44, inField: TOUCH.minDp },
  /** The field a search is typed into; `text` is where the text begins, after the icon. */
  search: {
    room: {
      screen: { top: 4, side: 16, bottom: 10 },
      sheet: { top: 10, side: 0, bottom: 0 },
    },
    height: 50,
    iconLeft: 16,
    text: 50,
    right: 2,
  },
  /** One choice in a bar of equal segments, an icon over its label. */
  segments: { side: 16, bottom: 12, padding: 3, gap: 3, minHeight: 54, labelGap: 3, least: 60 },
  /** Around what a screen scrolls when it is a list or tiles. */
  list: { top: 2, side: 16, bottom: 20 },
  /** A section of a list: around its name, and under its last row; the room of both adds up. */
  listSection: { titleTop: 6, titleBottom: 2, bottom: 8 },
  tiles: { gap: 10, inLine: 3, least: 100 },
  tile: {
    top: 12,
    side: 6,
    bottom: 10,
    gap: 6,
    nameLines: 2,
    cornerTop: 8,
    cornerRight: 10,
    pressedScale: 0.97,
    /** The sign that it can be dragged, in its left top corner, and its look while a finger holds it. */
    gripTop: 8,
    gripLeft: 8,
    lifted: { scale: 1.03, shadowTop: 14, shadowBlur: 30 },
    /** Around the sign of a tile that adds one more. */
    addBox: 44,
  },
  /** A dashed button that adds one more: across a screen's list, and in a card. */
  addButton: {
    /** The reason under an inactive one. */
    reasonTop: 12,
    list: { minHeight: 54, gap: 8, side: 12, padding: 6 },
    card: { minHeight: 48, gap: 6, side: 12, padding: 6 },
  },
  /** Around the button that adds an exercise under a list. */
  listEnd: { top: 6 },
  /** A dashed row that leads to one more list. */
  linkRow: { top: 12, minHeight: 52, side: 14, gap: 10 },
  /** A card of a choice of two in a line: an icon, a name and an example. */
  choiceCards: { gap: 8, inLine: 2, least: 130 },
  choiceCard: { minHeight: 96, padding: 12, gap: 6 },
  /** A choice of small pictures; a chosen one has `strongBorder`. */
  pictures: { gap: 6, inLine: 6, least: 44, padding: 8, radius: 14 },
  /** A field of several lines: a name that is the title of the form, and a note. */
  textField: {
    side: 16,
    padding: 14,
    title: { minHeight: 56 },
    note: { minHeight: 97 },
  },
  /** The row under a name that looks like another one; `top` is between the two. */
  lookalike: { top: 8, height: 42, side: 12, padding: 10, radius: 12, gap: 10 },
  /** The bar under a form with its button. */
  footer: { top: 10, side: 16, bottom: 16 },
  /** The list of sets: the columns between the set's number and the end, a row, and the open set. */
  setList: {
    first: 32,
    end: 28,
    headMinHeight: 34,
    rowMinHeight: 52,
    /** The round sign of a done set, in the room at the end. */
    check: 24,
    open: { vertical: 6, outside: 4, top: 2, side: 12, bottom: 4, radius: 14, headMinHeight: 42 },
    remove: { gap: 4, padding: 6, side: 8, radius: 10 },
    add: { top: 10, bottom: 12, hintBottom: 13 },
  },
  /** `asideGap` is before the action at the end of a row. */
  listRow: { minHeight: 58, padding: 7, gap: 12, box: 38, asideGap: 8 },
  /** The one action of a row, and a filled one at the end of a header. */
  pill: { height: 40, side: 12, gap: 6, filledSide: 18 },
  /** The line under a header that says what to do on the screen. */
  screenHint: { side: 20, bottom: 10 },
  /** Why a screen is not as usual; `bottom` is under one between the parts
   * of a screen, `inForm` over and under one in a form, besides the form's own gap. */
  infoBox: { gap: 10, vertical: 12, side: 14, outside: 16, bottom: 12, inForm: 14 },
  emptyList: { top: 35, side: 4, bottom: 13 },
  /** The body figure: in the box of a row, as a choice, on a tile, and at the head of a screen on a box of its own. */
  figure: {
    row: { width: 16, height: 26 },
    choice: { width: 24, height: 38 },
    tile: { width: 40, height: 62 },
    head: { width: 44, height: 68 },
  },
  /** Letters in the place of a figure; `around` makes them as high as the figure where it stands alone. */
  letters: {
    row: { side: 28, radius: 9, around: 0 },
    choice: { side: 30, radius: 10, around: 4 },
    tile: { side: 44, radius: 14, around: 9 },
    head: { side: 52, radius: 14, around: 0 },
  },
  /** The figure's box at the head of a list, and the number of its rows beside it. */
  listHead: { side: 20, bottom: 12, gap: 14, box: { width: 72, height: 80 } },
  /** A small filled button in a box that says something. */
  smallAction: { side: 10, padding: 6 },
  /** A bordered button across the screen; `reasonGap` is above the reason it is inactive. */
  outlinedButton: { minHeight: 52, gap: 8, reasonGap: 8 },
  /**
   * A sheet over the bottom of the screen: its top corners, the grip, its lines and its two buttons,
   * which stand under each other when the least width of one does not fit.
   */
  sheet: {
    maxHeight: '88%',
    radius: 26,
    top: 8,
    side: 16,
    bottom: 20,
    grip: { width: 40, height: 4, radius: 2, bottom: 12 },
    lines: { top: 12, gap: 12, bottom: 18, iconGap: 10, iconTop: 1 },
    /** A sheet with a field: over its title, and between its parts. */
    form: { top: 12, titleGap: 16, gap: 12 },
    buttons: { gap: 8, side: 8, cancel: { share: 1, least: 92 }, action: { share: 2, least: 120 } },
  },
  /** A row that folds a part of a list: a sign in a box, a name, a number, an arrow. */
  listFold: { minHeight: 56, gap: 12 },
  /** A small action in words over a list. */
  linkButton: { height: 32, side: 4, gap: 4, top: 6, bottom: 4 },
  /** The parts of «Сегодня», one under another. */
  today: { gap: 14 },
  /** A card that is one button. */
  tapCard: { padding: 16, gap: 12 },
  /** The exercises of a workout, one under another. */
  workout: {
    empty: { top: 35, side: 4, bottom: 19 },
    add: { top: 10, bottom: 12 },
    /** «Завершить тренировку» or «Отменить тренировку» under it. */
    end: { top: 6 },
    closed: { minHeight: 60, vertical: 8, side: 14, gap: 10 },
    open: {
      outside: 8,
      top: 2,
      side: 14,
      bottom: 14,
      title: { top: 10, bottom: 4, left: 2, gap: 8, minHeight: 44 },
    },
    /** «Прошлый раз» between the title and the spread sets. */
    lastTime: { side: 2, bottom: 8, gap: 6 },
    /** A dot per set; `inLine` as wide as they may stand beside the name. */
    dots: { size: 9, gap: 3, maxWidth: 80 },
    /**
     * The sets before the open one and after it, as sheets of paper under it: of each `seen` is seen,
     * and it is narrower by `step` a side than the one over it.
     */
    pages: { most: 3, height: 17, seen: 3, step: 4 },
    /** All sets in one line under them. */
    line: {
      top: 10,
      right: 4,
      bottom: 6,
      left: 6,
      gap: 8,
      minHeight: 34,
      chip: { side: 5, radius: 6, gap: 2 },
    },
    /** The round arrow at the end of that line and of «Свернуть». */
    arrow: 24,
    /** «Свернуть» under the spread sets. */
    fold: { bottom: 8, height: 32, left: 12, right: 6, gap: 4 },
    complete: { top: 8, bottom: 10, height: 56, radius: 14, gap: 8 },
    /** `labelLeast`: with less room for its icon and text the button goes under them. */
    begun: { top: 8, bottom: 2, vertical: 10, side: 12, radius: 12, gap: 8, labelLeast: 164 },
  },
  /** What a screen's «⋯» opens, under the header's buttons. */
  menu: { right: 14, minWidth: 210, padding: 6, item: { gap: 10, side: 12, radius: 12 } },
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
 * name still fits a fifth of a 360 dp wide phone. Letters that are a picture do not grow at all.
 */
export const MAX_FONT_SCALE = { tab: 1.08, picture: 1 } as const;
/** Opacity of pressed and inactive controls, of a form that is only looked at, and of a muted row's sign. */
export const OPACITY = {
  pressed: 0.85,
  inactive: 0.4,
  chosenDetail: 0.7,
  notChosen: 0.35,
  mutedSign: 0.6,
} as const;
/** How long a thing that is new on the screen is marked. */
export const MARK_MS = 1_800;
/** How often a list that is watched says how far it is scrolled: every frame. */
export const SCROLL_EVENT_MS = 16;
/** How long an element of a list takes to its new place. */
export const MOVE_MS = 150;
/**
 * How a list scrolls by itself while an element of it is held near its top or its bottom edge: how near,
 * and how fast at the edge itself. `after`: how far the finger goes first, so that a mere touch of an
 * element at the edge scrolls nothing. `longestFrameMs`: a frame that came later scrolls no further.
 */
export const EDGE_SCROLL = { zone: 64, perSecond: 600, after: 8, longestFrameMs: 50 } as const;
/** WCAG AA for text; every palette is tested against it (contrast.test.ts). */
export const MIN_TEXT_CONTRAST = 4.5;
