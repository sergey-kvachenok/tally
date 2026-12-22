import { MUSCLE_GROUP, type MuscleGroup } from '@tally/shared/model';

// The body figure of a muscle group: the agreed drawing of the prototype, in a 40 × 62 box. It is seen
// from the front or from behind, and the part of the group is marked.

export const FIGURE_BOX = { width: 40, height: 62 } as const;

type Bar = {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly radius: number;
};
export type FigureShape =
  | { readonly circle: { readonly x: number; readonly y: number; readonly radius: number } }
  | { readonly bar: Bar }
  | { readonly path: string };

const circle = (x: number, y: number, radius: number): FigureShape => ({
  circle: { x, y, radius },
});
const bar = (x: number, y: number, width: number, height: number, radius: number): FigureShape => ({
  bar: { x, y, width, height, radius },
});

const PART = {
  head: [circle(20, 6.5, 4.6)],
  shoulders: [circle(10.8, 15.4, 3.6), circle(29.2, 15.4, 3.6)],
  chest: [bar(13.2, 12, 6.5, 8, 2.6), bar(20.3, 12, 6.5, 8, 2.6)],
  core: [bar(14.2, 21, 5.5, 11.5, 2.2), bar(20.3, 21, 5.5, 11.5, 2.2)],
  arms: [bar(7, 19.4, 4.2, 8.6, 2.1), bar(28.8, 19.4, 4.2, 8.6, 2.1)],
  forearms: [bar(6, 29, 4, 10, 2), bar(30, 29, 4, 10, 2)],
  hips: [bar(14.2, 33.5, 11.6, 4.5, 2)],
  thighsFront: [bar(13.6, 39, 6, 12.5, 2.8), bar(20.4, 39, 6, 12.5, 2.8)],
  calves: [bar(14.2, 52.5, 4.8, 8.5, 2.2), bar(21, 52.5, 4.8, 8.5, 2.2)],
  upperBack: [bar(13.2, 11.6, 13.6, 6, 2.6)],
  lats: [{ path: 'M13.4 18.6h6v13.4l-4.4-1.6z' }, { path: 'M26.6 18.6h-6v13.4l4.4-1.6z' }],
  glutes: [bar(13.6, 32.4, 6, 7, 3), bar(20.4, 32.4, 6, 7, 3)],
  thighsBack: [bar(13.6, 40.4, 6, 11.2, 2.8), bar(20.4, 40.4, 6, 11.2, 2.8)],
} as const satisfies Readonly<Record<string, readonly FigureShape[]>>;
type Part = keyof typeof PART;

const FRONT = [
  'head',
  'shoulders',
  'chest',
  'core',
  'arms',
  'forearms',
  'hips',
  'thighsFront',
  'calves',
] as const satisfies readonly Part[];
const BACK = [
  'head',
  'shoulders',
  'upperBack',
  'lats',
  'arms',
  'forearms',
  'glutes',
  'thighsBack',
  'calves',
] as const satisfies readonly Part[];

type Figure =
  | { readonly view: typeof FRONT; readonly marked: (typeof FRONT)[number] }
  | { readonly view: typeof BACK; readonly marked: (typeof BACK)[number] };

const FIGURE_OF: Readonly<Record<MuscleGroup, Figure>> = {
  [MUSCLE_GROUP.Chest]: { view: FRONT, marked: 'chest' },
  [MUSCLE_GROUP.UpperBack]: { view: BACK, marked: 'upperBack' },
  [MUSCLE_GROUP.Lats]: { view: BACK, marked: 'lats' },
  [MUSCLE_GROUP.Shoulders]: { view: FRONT, marked: 'shoulders' },
  [MUSCLE_GROUP.Biceps]: { view: FRONT, marked: 'arms' },
  [MUSCLE_GROUP.Triceps]: { view: BACK, marked: 'arms' },
  [MUSCLE_GROUP.Forearms]: { view: FRONT, marked: 'forearms' },
  [MUSCLE_GROUP.Core]: { view: FRONT, marked: 'core' },
  [MUSCLE_GROUP.Quads]: { view: FRONT, marked: 'thighsFront' },
  [MUSCLE_GROUP.Hamstrings]: { view: BACK, marked: 'thighsBack' },
  [MUSCLE_GROUP.Glutes]: { view: BACK, marked: 'glutes' },
  [MUSCLE_GROUP.Calves]: { view: BACK, marked: 'calves' },
};

/** The parts a group's figure is drawn of, in order. */
export const figureParts = (
  group: MuscleGroup,
): readonly {
  readonly part: Part;
  readonly shapes: readonly FigureShape[];
  readonly isMarked: boolean;
}[] => {
  const { view, marked } = FIGURE_OF[group];
  return view.map((part) => ({ part, shapes: PART[part], isMarked: part === marked }));
};
