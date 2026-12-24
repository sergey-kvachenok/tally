import type { ReactNode } from 'react';
import { View } from 'react-native';

import { useTheme } from '@/lib/theme/use-theme';

import { pillLook } from './pill-look';
import { TapArea } from './tap-area';
import { UiText } from './ui-text';

type Props = {
  /** What its tap does, on a pill under what it shows. */
  readonly label: string;
  /** What TalkBack says of the whole card. */
  readonly accessibilityLabel: string;
  readonly onPress: () => void;
  readonly children: ReactNode;
  readonly testID: string;
};

/** A card that is one button, with the name of its action drawn as a button in it. */
export const TapCard = ({ label, accessibilityLabel, onPress, children, testID }: Props) => {
  const { theme } = useTheme();
  const { tapCard, border, pill } = theme.layout;
  return (
    <TapArea
      testID={testID}
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={{
        alignItems: 'flex-start',
        gap: tapCard.gap,
        padding: tapCard.padding,
        borderWidth: border,
        borderColor: theme.colors.text,
        borderRadius: theme.radii.tile,
      }}
    >
      {children}
      <View style={[pillLook(theme, true), { minHeight: pill.height }]}>
        <UiText weight="bold" tone="onAccent">
          {label}
        </UiText>
      </View>
    </TapArea>
  );
};
