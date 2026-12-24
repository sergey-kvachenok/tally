import { View } from 'react-native';

import { SectionTitle } from '@/components/ui';
import { useTheme } from '@/lib/theme/use-theme';

/** The name over a part of a list. */
export const ListSectionTitle = ({ children }: { readonly children: string }) => {
  const { titleTop, titleBottom } = useTheme().theme.layout.listSection;
  return (
    <View style={{ marginTop: titleTop, marginBottom: titleBottom }}>
      <SectionTitle>{children}</SectionTitle>
    </View>
  );
};

/** The room under a part of a list. */
export const ListSectionEnd = () => (
  <View style={{ height: useTheme().theme.layout.listSection.bottom }} />
);
