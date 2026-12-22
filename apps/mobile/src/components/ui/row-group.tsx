import type { ReactNode } from 'react';
import { View } from 'react-native';

import { useTheme } from '@/lib/theme/use-theme';

import { UiText } from './ui-text';

type Props = { readonly title: string; readonly children: ReactNode };

/** A named section: its rows in one bordered card. */
export const RowGroup = ({ title, children }: Props) => {
  const { theme } = useTheme();
  const { group, border } = theme.layout;
  return (
    <View style={{ gap: group.labelGap }}>
      <UiText
        size="overline"
        weight="bold"
        tone="textSecondary"
        heading
        style={{ textTransform: 'uppercase' }}
      >
        {title}
      </UiText>
      <View
        style={{
          paddingHorizontal: group.side,
          borderWidth: border,
          borderColor: theme.colors.line,
          borderRadius: theme.radii.card,
        }}
      >
        {children}
      </View>
    </View>
  );
};
