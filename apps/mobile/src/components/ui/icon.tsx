import { memo } from 'react';
import Svg, { Circle, Path } from 'react-native-svg';

import { useTheme } from '@/lib/theme/use-theme';

import { ICON_SHAPE, type IconName } from './icon-shapes';

type Props = {
  readonly name: IconName;
  readonly color: string;
  /** The size of an icon beside a value; without it, the size of an icon that acts alone. */
  readonly small?: boolean;
};

const VIEW_BOX = 24;

/** A stroked icon. It says nothing to TalkBack: the control around it carries the label. */
export const Icon = memo(function Icon({ name, color, small = false }: Props) {
  const { theme } = useTheme();
  const { size, small: smallSize, stroke } = theme.layout.icon;
  const box = small ? smallSize : size;
  const { circle, paths } = ICON_SHAPE[name];
  return (
    <Svg
      width={box}
      height={box}
      viewBox={`0 0 ${VIEW_BOX} ${VIEW_BOX}`}
      fill="none"
      stroke={color}
      strokeWidth={stroke}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {circle === undefined ? null : <Circle cx={circle.x} cy={circle.y} r={circle.radius} />}
      {paths.map((d) => (
        <Path key={d} d={d} />
      ))}
    </Svg>
  );
});
