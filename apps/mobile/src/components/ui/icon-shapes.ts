// The icons' drawings: strokes in a 24 × 24 box, the agreed ones of the prototype. A step adds
// the icons its screens use.

export const ICON = {
  Clock: 'clock',
  Lines: 'lines',
  Book: 'book',
  Trend: 'trend',
  Gear: 'gear',
  Minus: 'minus',
  Plus: 'plus',
  Fold: 'fold',
  Unfold: 'unfold',
  Warning: 'warning',
} as const;
export type IconName = (typeof ICON)[keyof typeof ICON];

type IconShape = {
  readonly circle?: { readonly x: number; readonly y: number; readonly radius: number };
  readonly paths: readonly string[];
};

export const ICON_SHAPE: Readonly<Record<IconName, IconShape>> = {
  [ICON.Clock]: { circle: { x: 12, y: 12, radius: 8.5 }, paths: ['M12 7.5V12l3 2'] },
  [ICON.Lines]: { paths: ['M5 6h14M5 12h14M5 18h9'] },
  [ICON.Book]: {
    paths: [
      'M4 5h6a3 3 0 0 1 3 3v12a2 2 0 0 0-2-2H4z',
      'M20 5h-6a3 3 0 0 0-3 3v12a2 2 0 0 1 2-2h7z',
    ],
  },
  [ICON.Trend]: { paths: ['M4 18l5-6 4 3 7-9'] },
  [ICON.Gear]: {
    circle: { x: 12, y: 12, radius: 3 },
    paths: [
      'M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M18.7 5.3l-2.1 2.1M7.4 16.6l-2.1 2.1',
    ],
  },
  [ICON.Minus]: { paths: ['M5 12h14'] },
  [ICON.Plus]: { paths: ['M12 5v14M5 12h14'] },
  [ICON.Fold]: { paths: ['M6 15l6-6 6 6'] },
  [ICON.Unfold]: { paths: ['M6 9l6 6 6-6'] },
  [ICON.Warning]: { paths: ['M12 4l9 16H3z', 'M12 10v4M12 17v.5'] },
};
