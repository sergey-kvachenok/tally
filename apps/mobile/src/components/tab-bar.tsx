import { TABS, tabTestId } from '@tally/shared/model';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { Keyboard, View } from 'react-native';

import { TabButton, useOneAtATime } from '@/components/ui';
import { useMessages } from '@/lib/i18n/use-messages';
import { useIsTabBarShown } from '@/lib/navigation/tab-bar-place';
import { TAB_TITLE } from '@/lib/navigation/tab-titles';
import { useGuardOnReturn } from '@/lib/navigation/use-guard-on-return';
import { useTheme } from '@/lib/theme/use-theme';

import { TAB_ICON } from './tab-icons';

/** The bottom bar: the tabs of requirements 1, in the order of TABS. */
export const TabBar = ({ state, emitter, navigateToTab, insets }: BottomTabBarProps) => {
  const t = useMessages();
  const { theme } = useTheme();
  const { minHeight, bottom } = theme.layout.tabBar;
  const current = state.routes[state.index]?.key;
  const isShown = useIsTabBarShown();
  // «Завершить» of a workout stands where a tab is once the workout is gone.
  const oneAtATime = useOneAtATime();
  useGuardOnReturn(oneAtATime);
  if (!isShown) return null;
  return (
    <View
      accessibilityRole="tablist"
      style={{
        flexDirection: 'row',
        minHeight: minHeight + insets.bottom,
        paddingBottom: bottom + insets.bottom,
        borderTopWidth: theme.layout.hairline,
        borderTopColor: theme.colors.line,
        backgroundColor: theme.colors.background,
      }}
    >
      {TABS.map((tab) => {
        const route = state.routes.find(({ name }) => name === tab);
        if (route === undefined) return null;
        const selected = route.key === current;
        return (
          <TabButton
            key={tab}
            testID={tabTestId(tab)}
            icon={TAB_ICON[tab]}
            label={t(TAB_TITLE[tab])}
            selected={selected}
            onPress={() => {
              oneAtATime(() => {
                // The keyboard of a field on this screen goes away with the screen.
                Keyboard.dismiss();
                const event = emitter.emit({
                  type: 'tabPress',
                  target: route.key,
                  canPreventDefault: true,
                });
                if (!selected && !event.defaultPrevented) navigateToTab(route.key);
              });
            }}
          />
        );
      })}
    </View>
  );
};
