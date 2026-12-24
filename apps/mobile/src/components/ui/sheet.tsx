import type { ComponentProps } from 'react';
import { ScrollView, StyleSheet } from 'react-native';

import { useTheme } from '@/lib/theme/use-theme';

import { Overlay } from './overlay';
import { SheetGrip, SheetPanel, useSheetRoom } from './sheet-panel';

type Props = Omit<ComponentProps<typeof Overlay>, 'scrim'>;

/** Something asked over the bottom of the screen; with a large system font it scrolls. */
export const Sheet = ({ testID, children, ...overlay }: Props) => {
  const { theme } = useTheme();
  const room = useSheetRoom();
  return (
    <Overlay {...overlay} testID={testID} scrim={theme.colors.scrim}>
      <SheetPanel testID={testID}>
        <ScrollView
          style={styles.scroll}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={room}
        >
          <SheetGrip />
          {children}
        </ScrollView>
      </SheetPanel>
    </Overlay>
  );
};

const styles = StyleSheet.create({ scroll: { flexGrow: 0 } });
