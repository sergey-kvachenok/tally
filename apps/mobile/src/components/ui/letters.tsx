import { View } from 'react-native';

import type { Theme } from '@/lib/theme/tokens';
import { useTheme } from '@/lib/theme/use-theme';

import { UiText } from './ui-text';

type Props = {
  /** As many as the square has room for. */
  readonly letters: string;
  readonly size: keyof Theme['layout']['letters'];
};

const TEXT_SIZE = {
  row: 'lettersRow',
  choice: 'lettersChoice',
  tile: 'lettersTile',
  head: 'lettersHead',
} as const satisfies Record<Props['size'], keyof Theme['type']>;

/** Letters on a filled square in the place of a picture; TalkBack reads the name beside it. */
export const Letters = ({ letters, size }: Props) => {
  const { theme } = useTheme();
  const { border, letters: sizes } = theme.layout;
  const { side, radius, around } = sizes[size];
  return (
    <View
      aria-hidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width: side,
        height: side,
        marginVertical: around,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: border,
        borderColor: theme.colors.text,
        borderRadius: radius,
        backgroundColor: theme.colors.accentSecondary,
      }}
    >
      <UiText
        size={TEXT_SIZE[size]}
        weight="heading"
        tone="onAccentSecondary"
        lines={1}
        maxFontScale={theme.maxFontScale.picture}
      >
        {letters}
      </UiText>
    </View>
  );
};
