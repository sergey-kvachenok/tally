import type { MuscleGroup } from '@tally/shared/model';
import { Fragment, memo } from 'react';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import type { Theme } from '@/lib/theme/tokens';
import { useTheme } from '@/lib/theme/use-theme';

import { FIGURE_BOX, figureParts, type FigureShape } from '../lib/figure-shapes';

type Props = {
  readonly group: MuscleGroup;
  readonly size: keyof Theme['layout']['figure'];
};
type Paint = { readonly fill: string; readonly stroke: string };

const shapeOf = (shape: FigureShape, paint: Paint) => {
  if ('circle' in shape) {
    const { x, y, radius } = shape.circle;
    return <Circle cx={x} cy={y} r={radius} {...paint} />;
  }
  if ('path' in shape) return <Path d={shape.path} {...paint} />;
  const { radius, ...bar } = shape.bar;
  return <Rect {...bar} rx={radius} {...paint} />;
};

/** The body with the group's muscles marked. It says nothing to TalkBack: the name beside it does. */
export const GroupFigure = memo(function GroupFigure({ group, size }: Props) {
  const { theme } = useTheme();
  const { figure, figureMark, figureEdge } = theme.colors;
  const marked: Paint = { fill: figureMark, stroke: figureEdge };
  const plain: Paint = { fill: figure, stroke: 'none' };
  return (
    <Svg {...theme.layout.figure[size]} viewBox={`0 0 ${FIGURE_BOX.width} ${FIGURE_BOX.height}`}>
      {figureParts(group).flatMap(({ part, shapes, isMarked }) =>
        shapes.map((shape, index) => (
          <Fragment key={`${part} ${index}`}>{shapeOf(shape, isMarked ? marked : plain)}</Fragment>
        )),
      )}
    </Svg>
  );
});
