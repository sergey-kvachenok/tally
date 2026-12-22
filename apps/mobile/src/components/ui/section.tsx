import type { ReactNode } from 'react';
import { View } from 'react-native';

import { useTheme } from '@/lib/theme/use-theme';

import { UiText } from './ui-text';

type Props = { readonly title: string; readonly children: ReactNode };

/** A named part of a screen: its name over what it holds. */
export const Section = ({ title, children }: Props) => {
  const { theme } = useTheme();
  return (
    <View style={{ gap: theme.layout.group.labelGap }}>
      <UiText
        size="overline"
        weight="bold"
        tone="textSecondary"
        heading
        style={{ textTransform: 'uppercase' }}
      >
        {title}
      </UiText>
      {children}
    </View>
  );
};
