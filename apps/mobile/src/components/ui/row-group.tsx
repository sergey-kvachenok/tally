import type { ReactNode } from 'react';
import { View } from 'react-native';

import { useTheme } from '@/lib/theme/use-theme';

import { Section } from './section';

type Props = { readonly title: string; readonly children: ReactNode };

/** A section whose rows are in one bordered card. */
export const RowGroup = ({ title, children }: Props) => {
  const { theme } = useTheme();
  const { group, border } = theme.layout;
  return (
    <Section title={title}>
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
    </Section>
  );
};
