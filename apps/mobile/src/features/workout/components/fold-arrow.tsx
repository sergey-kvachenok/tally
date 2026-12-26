import { View } from 'react-native';

import { Icon, ICON } from '@/components/ui';
import { useTheme } from '@/lib/theme/use-theme';

type Props = { readonly isOpen: boolean; readonly tone: 'text' | 'textSecondary' };

/** The small round arrow at the end of what spreads the sets out, and of what stacks them again. */
export const FoldArrow = ({ isOpen, tone }: Props) => {
  const { theme } = useTheme();
  const { arrow } = theme.layout.workout;
  return (
    <View
      style={{
        width: arrow,
        height: arrow,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: arrow / 2,
        backgroundColor: theme.colors.surfaceRaised,
      }}
    >
      <Icon name={isOpen ? ICON.Fold : ICON.Unfold} color={theme.colors[tone]} size="chip" />
    </View>
  );
};
