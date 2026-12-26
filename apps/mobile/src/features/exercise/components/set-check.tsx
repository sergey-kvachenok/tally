import { View } from 'react-native';

import { Icon, ICON } from '@/components/ui';
import { useTheme } from '@/lib/theme/use-theme';

/** The sign of a done set at the end of its row. */
export const SetCheck = () => {
  const { theme } = useTheme();
  const { check } = theme.layout.setList;
  return (
    <View
      style={{
        width: check,
        height: check,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: check / 2,
        backgroundColor: theme.colors.accentSecondary,
      }}
    >
      <Icon name={ICON.Check} color={theme.colors.onAccentSecondary} size="inRow" />
    </View>
  );
};
