import { useRef } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/lib/theme/use-theme';

import { Icon } from './icon';
import type { IconName } from './icon-shapes';
import { Overlay } from './overlay';
import { TapArea } from './tap-area';
import { UiText } from './ui-text';

type MenuItem = {
  readonly icon: IconName;
  readonly label: string;
  /** Small, at the end of the line. */
  readonly value?: string | undefined;
  readonly onPress: () => void;
  readonly testID: string;
};

type Props = {
  readonly items: readonly MenuItem[];
  readonly closeLabel: string;
  /** After a choice too: it is called before the choice's own `onPress`. */
  readonly onClose: () => void;
  readonly testID: string;
};

/** What a screen's «⋯» opens, under the end of its header. */
export const Menu = ({ items, closeLabel, onClose, testID }: Props) => {
  const { theme } = useTheme();
  const { top } = useSafeAreaInsets();
  const { menu, header, iconButton, border } = theme.layout;
  // One choice of one menu: a second fast tap comes before it is gone.
  const isChosen = useRef(false);
  return (
    <Overlay testID={testID} closeLabel={closeLabel} onClose={onClose}>
      <View
        testID={testID}
        accessibilityViewIsModal
        accessibilityRole="menu"
        style={{
          position: 'absolute',
          top: top + header.top + iconButton.alone,
          right: menu.right,
          minWidth: menu.minWidth,
          padding: menu.padding,
          borderWidth: border,
          borderColor: theme.colors.text,
          borderRadius: theme.radii.button,
          backgroundColor: theme.colors.background,
        }}
      >
        {items.map(({ icon, label, value, onPress, testID: itemId }) => (
          <TapArea
            key={itemId}
            testID={itemId}
            accessibilityRole="menuitem"
            accessibilityLabel={value === undefined ? label : `${label}, ${value}`}
            onPress={() => {
              if (isChosen.current) return;
              isChosen.current = true;
              onClose();
              onPress();
            }}
            pressedStyle={{ backgroundColor: theme.colors.surface }}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'flex-start',
              gap: menu.item.gap,
              paddingHorizontal: menu.item.side,
              borderRadius: menu.item.radius,
            }}
          >
            <Icon name={icon} color={theme.colors.text} />
            <UiText size="item" weight="semiBold" style={{ flexGrow: 1, flexShrink: 1 }}>
              {label}
            </UiText>
            {value === undefined ? null : (
              <UiText size="caption" weight="heading" tone="textSecondary">
                {value}
              </UiText>
            )}
          </TapArea>
        ))}
      </View>
    </Overlay>
  );
};
