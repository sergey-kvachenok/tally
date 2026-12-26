import type { ComponentProps, ReactElement } from 'react';
import { SectionList, type SectionListProps, StyleSheet } from 'react-native';

import { useTheme } from '@/lib/theme/use-theme';

import { Overlay } from './overlay';
import { SheetGrip, SheetPanel, useSheetRoom } from './sheet-panel';

type Props<Item, Section> = Omit<ComponentProps<typeof Overlay>, 'scrim' | 'children'> &
  Pick<
    SectionListProps<Item, Section>,
    'sections' | 'keyExtractor' | 'renderItem' | 'renderSectionHeader' | 'renderSectionFooter'
  > & {
    /** Over the list; it scrolls away with it. */
    readonly header: ReactElement;
    /** In the place of a list that has nothing. */
    readonly empty: ReactElement;
    /** Under the last row, or under what stands in the place of the list. */
    readonly footer?: ReactElement | undefined;
  };

/** A long list asked over the bottom of the screen; only the rows near what is seen are mounted. */
export const ListSheet = <Item, Section>({
  testID,
  header,
  empty,
  footer,
  sections,
  keyExtractor,
  renderItem,
  renderSectionHeader,
  renderSectionFooter,
  ...overlay
}: Props<Item, Section>) => {
  const { theme } = useTheme();
  const room = useSheetRoom();
  return (
    <Overlay {...overlay} testID={testID} scrim={theme.colors.scrim}>
      <SheetPanel testID={testID}>
        <SectionList
          sections={sections}
          {...(keyExtractor === undefined ? {} : { keyExtractor })}
          renderItem={renderItem}
          renderSectionHeader={renderSectionHeader}
          renderSectionFooter={renderSectionFooter}
          stickySectionHeadersEnabled={false}
          ListHeaderComponent={
            <>
              <SheetGrip />
              {header}
            </>
          }
          ListEmptyComponent={empty}
          ListFooterComponent={footer}
          style={styles.list}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={room}
        />
      </SheetPanel>
    </Overlay>
  );
};

const styles = StyleSheet.create({ list: { flexGrow: 0 } });
