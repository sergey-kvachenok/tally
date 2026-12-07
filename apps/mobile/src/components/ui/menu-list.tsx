import { View } from 'react-native';

import { useTheme } from '@/lib/theme/use-theme';

import { TapArea } from './tap-area';
import { UiText } from './ui-text';

export type MenuItem = {
  readonly key: string;
  readonly label: string;
  readonly onPress: () => void;
  readonly destructive?: boolean;
};

type Props = { readonly items: readonly MenuItem[]; readonly testID: string };

/** Rows of a menu sheet ("⋯", long press): one 56 dp row per action, no confirmations. */
export const MenuList = ({ items, testID }: Props) => {
  const { theme } = useTheme();
  return (
    <View testID={testID}>
      {items.map((item) => (
        <TapArea
          key={item.key}
          testID={`${testID}-${item.key}`}
          accessibilityLabel={item.label}
          onPress={item.onPress}
          style={{
            minHeight: theme.touch.actionDp,
            borderBottomWidth: theme.layout.hairline,
            borderBottomColor: theme.colors.line,
          }}
        >
          <UiText size="body" weight="medium" tone={item.destructive === true ? 'warning' : 'text'}>
            {item.label}
          </UiText>
        </TapArea>
      ))}
    </View>
  );
};
