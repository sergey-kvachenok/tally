import type { ReactNode } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/lib/theme/use-theme';

/** The room around what a sheet holds. */
export const useSheetRoom = () => {
  const { sheet } = useTheme().theme.layout;
  const { bottom } = useSafeAreaInsets();
  return {
    paddingTop: sheet.top,
    paddingHorizontal: sheet.side,
    paddingBottom: sheet.bottom + bottom,
  };
};

/** The short line at the top of a sheet. */
export const SheetGrip = () => {
  const { theme } = useTheme();
  const { grip } = theme.layout.sheet;
  return (
    <View
      style={{
        alignSelf: 'center',
        width: grip.width,
        height: grip.height,
        marginBottom: grip.bottom,
        borderRadius: grip.radius,
        backgroundColor: theme.colors.line,
      }}
    />
  );
};

type Props = { readonly testID: string; readonly children: ReactNode };

/** The body of a sheet, as high as what it holds and never the whole screen; what is in it scrolls. */
export const SheetPanel = ({ testID, children }: Props) => {
  const { theme } = useTheme();
  const { sheet } = theme.layout;
  return (
    <View
      testID={testID}
      accessibilityViewIsModal
      style={{
        maxHeight: sheet.maxHeight,
        // What scrolls stays inside the round corners.
        overflow: 'hidden',
        backgroundColor: theme.colors.background,
        borderTopLeftRadius: sheet.radius,
        borderTopRightRadius: sheet.radius,
      }}
    >
      {children}
    </View>
  );
};
