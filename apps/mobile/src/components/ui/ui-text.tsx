import type { ReactNode } from 'react';
import { type StyleProp, Text, type TextStyle } from 'react-native';

import type { Palette } from '@/lib/theme/tokens';
import { useTheme } from '@/lib/theme/use-theme';

export type TextSize =
  'display' | 'number' | 'numberCompact' | 'title' | 'body' | 'label' | 'caption';
export type TextWeight = 'regular' | 'medium' | 'semiBold' | 'bold' | 'numbers';
export type TextTone = keyof Pick<
  Palette,
  'text' | 'textSecondary' | 'onAccent' | 'onToast' | 'toastAction' | 'warning' | 'accent'
>;

type Props = {
  readonly children: ReactNode;
  readonly size?: TextSize;
  readonly weight?: TextWeight;
  readonly tone?: TextTone;
  readonly strike?: boolean;
  readonly center?: boolean;
  readonly lines?: number;
  readonly testID?: string;
  readonly style?: StyleProp<TextStyle>;
};

/** Every text of the app: a size from the type scale, a font weight, a palette tone. */
export const UiText = ({
  children,
  size = 'body',
  weight = 'regular',
  tone = 'text',
  strike = false,
  center = false,
  lines,
  testID,
  style,
}: Props) => {
  const { theme } = useTheme();
  return (
    <Text
      testID={testID}
      {...(lines === undefined ? {} : { numberOfLines: lines })}
      style={[
        {
          color: theme.colors[tone],
          fontFamily: theme.fonts[weight],
          fontSize: theme.type[size],
          textDecorationLine: strike ? 'line-through' : 'none',
          textAlign: center ? 'center' : 'auto',
          fontVariant: ['tabular-nums'],
        },
        style,
      ]}
    >
      {children}
    </Text>
  );
};
