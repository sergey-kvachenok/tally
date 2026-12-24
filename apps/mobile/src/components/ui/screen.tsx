import type { ReactElement, ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/lib/theme/use-theme';

import { IconButton } from './icon-button';
import { ICON, type IconName } from './icon-shapes';
import { PART_TEST_ID } from './part-test-ids';
import { PillButton } from './pill-button';
import { UiText } from './ui-text';

type HeaderButton = {
  /** What TalkBack says of it. */
  readonly label: string;
  readonly onPress: () => void;
  readonly icon?: IconName;
};

type Props = {
  readonly title: string;
  /** The way back, on a screen that was opened from another one. */
  readonly back?: HeaderButton;
  /** The main action of the screen's list, at the end of the header. */
  readonly action?: HeaderButton;
  /** «⋯» after it: what else can be done with what is on the screen. */
  readonly menu?: Omit<HeaderButton, 'icon'>;
  /** What ends the state the screen is in, at the end of the header, in words. */
  readonly done?: Omit<HeaderButton, 'icon'>;
  /**
   * What is read at the end of the header, of one width whatever it shows (SteadyText): where the title
   * does not fit beside it, it stands on a line of its own, and a change of it moves nothing.
   */
  readonly aside?: ReactElement;
  readonly children: ReactNode;
  readonly testID: string;
};

/** A themed full screen under its title, below the status bar. Zero domain knowledge. */
export const Screen = ({ title, back, action, menu, done, aside, children, testID }: Props) => {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const { top, right, bottom, left, backLeft, gap } = theme.layout.header;
  const name = (
    <UiText
      size={back === undefined ? 'title' : 'innerTitle'}
      weight="heading"
      heading
      style={aside === undefined ? styles.title : styles.titleBeside}
    >
      {title}
    </UiText>
  );
  return (
    <View
      testID={testID}
      style={[styles.root, { backgroundColor: theme.colors.background, paddingTop: insets.top }]}
    >
      <View
        style={[
          styles.header,
          {
            gap,
            paddingTop: top,
            paddingRight: right,
            paddingBottom: bottom,
            paddingLeft: back === undefined ? left : backLeft,
          },
        ]}
      >
        {back === undefined ? null : (
          <IconButton
            testID={PART_TEST_ID.back(testID)}
            icon={back.icon ?? ICON.Back}
            label={back.label}
            onPress={back.onPress}
          />
        )}
        {aside === undefined ? (
          name
        ) : (
          <View style={[styles.lines, { columnGap: gap }]}>
            {name}
            <View style={styles.aside}>{aside}</View>
          </View>
        )}
        {action === undefined ? null : (
          <IconButton
            testID={PART_TEST_ID.action(testID)}
            icon={action.icon ?? ICON.Plus}
            label={action.label}
            onPress={action.onPress}
            isFilled
          />
        )}
        {done === undefined ? null : (
          <PillButton
            testID={PART_TEST_ID.done(testID)}
            label={done.label}
            onPress={done.onPress}
            isFilled
          />
        )}
        {menu === undefined ? null : (
          <IconButton
            testID={PART_TEST_ID.menu(testID)}
            icon={ICON.More}
            label={menu.label}
            onPress={menu.onPress}
          />
        )}
      </View>
      {children}
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center' },
  // A long word at a large text size breaks instead of pushing the action off the screen.
  title: { flex: 1, minWidth: 0 },
  lines: { flex: 1, minWidth: 0, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
  // Never narrower than its words: Android shrinks a text that may shrink instead of wrapping the line.
  titleBeside: { flexGrow: 1, flexShrink: 0, maxWidth: '100%' },
  aside: { marginLeft: 'auto' },
});
