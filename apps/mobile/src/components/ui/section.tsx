import type { ReactNode } from 'react';
import { View } from 'react-native';

import { useTheme } from '@/lib/theme/use-theme';

import { SectionTitle } from './section-title';

type Props = { readonly title: string; readonly children: ReactNode };

/** A named part of a screen: its name over what it holds. */
export const Section = ({ title, children }: Props) => {
  const { theme } = useTheme();
  return (
    <View style={{ gap: theme.layout.group.labelGap }}>
      <SectionTitle>{title}</SectionTitle>
      {children}
    </View>
  );
};
