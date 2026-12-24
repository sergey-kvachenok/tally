import type { ReactNode } from 'react';
import { type StyleProp, Text, type TextStyle } from 'react-native';

import type { Palette, Theme } from '@/lib/theme/tokens';
import { useTheme } from '@/lib/theme/use-theme';

type TextSize = keyof Theme['type'];
type TextWeight = keyof Theme['fonts'];
type TextTone = keyof Pick<
  Palette,
  | 'text'
  | 'textSecondary'
  | 'onAccent'
  | 'onAccentSecondary'
  | 'warning'
  | 'onWarning'
  | 'onToast'
  | 'toastAction'
>;

type Props = {
  readonly children: ReactNode;
  readonly size?: TextSize;
  readonly weight?: TextWeight;
  readonly tone?: TextTone;
  /** Read as a heading by TalkBack. */
  readonly heading?: boolean;
  readonly lines?: number;
  readonly maxFontScale?: number;
  readonly testID?: string;
  readonly style?: StyleProp<TextStyle>;
};

/** Every text of the app: a size from the type scale, a font weight, a palette tone. */
export const UiText = ({
  children,
  size = 'body',
  weight = 'regular',
  tone = 'text',
  heading = false,
  lines,
  maxFontScale,
  testID,
  style,
}: Props) => {
  const { theme } = useTheme();
  const { size: fontSize, line, tracking } = theme.type[size];
  return (
    <Text
      testID={testID}
      {...(heading ? { accessibilityRole: 'header' } : {})}
      {...(lines === undefined ? {} : { numberOfLines: lines })}
      {...(maxFontScale === undefined ? {} : { maxFontSizeMultiplier: maxFontScale })}
      style={[
        {
          color: theme.colors[tone],
          fontFamily: theme.fonts[weight],
          fontSize,
          lineHeight: fontSize * line,
          letterSpacing: fontSize * tracking,
          includeFontPadding: false,
        },
        weight === 'heading' ? null : TABULAR,
        style,
      ]}
    >
      {children}
    </Text>
  );
};

/** Digits of one width, so a changing number does not move what is beside it. */
const TABULAR: TextStyle = { fontVariant: ['tabular-nums'] };
