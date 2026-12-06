import { Text } from 'react-native';

import { useTheme } from '@/lib/theme/use-theme';

type Props = { readonly children: string; readonly testID?: string };

export const TitleText = ({ children, testID }: Props) => {
  const { theme } = useTheme();
  return (
    <Text
      testID={testID}
      accessibilityRole="header"
      style={{ color: theme.colors.text, fontFamily: theme.fonts.bold, fontSize: theme.type.title }}
    >
      {children}
    </Text>
  );
};
