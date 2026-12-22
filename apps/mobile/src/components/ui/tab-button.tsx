import { View } from 'react-native';

import { useTheme } from '@/lib/theme/use-theme';

import { Icon } from './icon';
import type { IconName } from './icon-shapes';
import { TapArea } from './tap-area';
import { UiText } from './ui-text';

type Props = {
  readonly icon: IconName;
  readonly label: string;
  readonly selected: boolean;
  readonly onPress: () => void;
  readonly testID: string;
};

/** One tab of the bottom bar: the icon (on a pill when chosen) over its name. */
export const TabButton = ({ icon, label, selected, onPress, testID }: Props) => {
  const { theme } = useTheme();
  const { gap, pill } = theme.layout.tabBar;
  const c = theme.colors;
  return (
    <TapArea
      testID={testID}
      accessibilityLabel={label}
      accessibilityRole="tab"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={{ flex: 1, alignItems: 'center', gap }}
    >
      <View
        // Without a colour this view draws nothing and React Native leaves it out; made only when
        // the tab is chosen, on Android it gets the colour alone, without its radius.
        collapsable={false}
        style={{
          ...pill,
          borderRadius: pill.height / 2,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: selected ? c.accent : undefined,
        }}
      >
        <Icon name={icon} color={selected ? c.onAccentIcon : c.textSecondary} />
      </View>
      <UiText
        size="tab"
        weight={selected ? 'bold' : 'semiBold'}
        tone={selected ? 'text' : 'textSecondary'}
        lines={1}
        maxFontScale={theme.maxFontScale.tab}
      >
        {label}
      </UiText>
    </TapArea>
  );
};
