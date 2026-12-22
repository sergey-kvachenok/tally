import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/lib/theme/use-theme';

import { TapArea } from './tap-area';
import { UiText } from './ui-text';

type Props = {
  readonly message: string;
  readonly testID: string;
  /** The action ("Undo"); omitted for a toast that only informs. */
  readonly action?: { readonly label: string; readonly onPress: () => void };
};

/** The bottom toast: an inverse surface above the tab bar. The host owns its lifetime. */
export const UndoToast = ({ message, testID, action }: Props) => {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const { toast, tabBar } = theme.layout;
  const { size, line } = theme.type.body;
  return (
    <View
      testID={testID}
      accessibilityLiveRegion="polite"
      style={{
        position: 'absolute',
        left: toast.side,
        right: toast.side,
        bottom: insets.bottom + tabBar.minHeight + toast.aboveTabBar,
        flexDirection: 'row',
        alignItems: 'center',
        gap: toast.gap,
        minHeight: toast.minHeight,
        paddingVertical: toast.padding,
        paddingLeft: toast.left,
        paddingRight: toast.right,
        borderRadius: theme.radii.card,
        backgroundColor: theme.colors.toast,
      }}
    >
      <UiText tone="onToast" style={{ flex: 1, paddingVertical: toast.padding }}>
        {message}
      </UiText>
      {action ? (
        <TapArea
          testID={`${testID}-action`}
          accessibilityLabel={action.label}
          onPress={action.onPress}
          drawnHeight={size * line + 2 * toast.actionPadding}
          style={{ paddingHorizontal: toast.actionPadding }}
        >
          <UiText weight="bold" tone="toastAction">
            {action.label}
          </UiText>
        </TapArea>
      ) : null}
    </View>
  );
};
