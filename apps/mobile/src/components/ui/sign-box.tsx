import type { ReactElement } from 'react';
import { View } from 'react-native';

import { useTheme } from '@/lib/theme/use-theme';

import { Icon } from './icon';
import { ICON, type IconName } from './icon-shapes';

type Props = {
  /** An icon, or a small picture; `done`: the sign of what is finished, on a ground of its own. */
  readonly sign: IconName | ReactElement | 'done';
  readonly color?: string;
  /** What it stands for is put away: it is pale. */
  readonly isMuted?: boolean;
};

/** The square at the start of a row with the sign of what the row names. */
export const SignBox = ({ sign, color, isMuted = false }: Props) => {
  const { theme } = useTheme();
  const { listRow, border } = theme.layout;
  const c = theme.colors;
  const isDone = sign === 'done';
  return (
    <View
      style={{
        width: listRow.box,
        height: listRow.box,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: border,
        borderColor: isDone ? c.text : c.line,
        borderRadius: theme.radii.control,
        backgroundColor: isDone ? c.accentSecondary : undefined,
        opacity: isMuted ? theme.opacity.mutedSign : 1,
      }}
    >
      {typeof sign === 'string' ? (
        <Icon
          name={isDone ? ICON.Check : sign}
          color={isDone ? c.onAccentSecondary : (color ?? c.text)}
          size="boxed"
        />
      ) : (
        sign
      )}
    </View>
  );
};
