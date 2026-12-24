import { memo } from 'react';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import type { Theme } from '@/lib/theme/tokens';
import { useTheme } from '@/lib/theme/use-theme';

import { ICON_SHAPE, type IconName } from './icon-shapes';

type Props = {
  readonly name: IconName;
  readonly color: string;
  readonly size?: keyof Theme['layout']['icon']['size'];
};

const VIEW_BOX = 24;

/** A stroked icon. It says nothing to TalkBack: the control around it carries the label. */
export const Icon = memo(function Icon({ name, color, size = 'alone' }: Props) {
  const { theme } = useTheme();
  const { size: sizes, stroke, strokes } = theme.layout.icon;
  const box = sizes[size];
  const { circle, dots, lid, squares, paths } = ICON_SHAPE[name];
  return (
    <Svg
      width={box}
      height={box}
      viewBox={`0 0 ${VIEW_BOX} ${VIEW_BOX}`}
      fill="none"
      stroke={color}
      strokeWidth={size in strokes ? strokes[size as keyof typeof strokes] : stroke}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {circle === undefined ? null : <Circle cx={circle.x} cy={circle.y} r={circle.radius} />}
      {dots?.at.map(({ x, y }) => (
        <Circle key={`${x} ${y}`} cx={x} cy={y} r={dots.radius} />
      ))}
      {lid === undefined ? null : <Rect {...lid} />}
      {squares?.at.map((corner) => (
        <Rect
          key={`${corner.x} ${corner.y}`}
          {...corner}
          width={squares.size}
          height={squares.size}
          rx={squares.radius}
        />
      ))}
      {paths.map((d) => (
        <Path key={d} d={d} />
      ))}
    </Svg>
  );
});
