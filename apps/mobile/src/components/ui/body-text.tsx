import { Text } from 'react-native';

import { useTheme } from '@/lib/theme/use-theme';

type Props = { readonly children: string; readonly secondary?: boolean; readonly testID?: string };

export const BodyText = ({ children, secondary = false, testID }: Props) => {
  const { theme } = useTheme();
  return (
    <Text
      testID={testID}
      style={{
        color: secondary ? theme.colors.textSecondary : theme.colors.text,
        fontFamily: theme.fonts.regular,
        fontSize: theme.type.body,
        marginTop: theme.spacing.sm,
      }}
    >
      {children}
    </Text>
  );
};
