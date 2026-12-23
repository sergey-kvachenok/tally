import type { ReactNode } from 'react';
import { View } from 'react-native';

import { useTheme } from '@/lib/theme/use-theme';

import { SectionTitle } from './section-title';

type Props = {
  readonly title: string;
  /** What is chosen in the section, after its name. */
  readonly value?: string;
  /** A control beside the name. */
  readonly aside?: ReactNode;
  readonly children: ReactNode;
};

/** A named part of a screen: its name over what it holds. */
export const Section = ({ title, value, aside, children }: Props) => {
  const { theme } = useTheme();
  return (
    <View style={{ gap: theme.layout.group.labelGap }}>
      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: theme.layout.group.labelGap,
        }}
      >
        <SectionTitle {...(value === undefined ? {} : { value })}>{title}</SectionTitle>
        {aside}
      </View>
      {children}
    </View>
  );
};
