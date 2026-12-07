import { MESSAGE_KEY } from '@tally/shared/i18n';
import { View } from 'react-native';

import { TapArea, UiText } from '@/components/ui';
import { useFormatMessage } from '@/lib/i18n/use-format-message';
import { useMessages } from '@/lib/i18n/use-messages';
import { useTheme } from '@/lib/theme/use-theme';

type Props = {
  readonly setNo: number;
  readonly isWarmup: boolean;
  readonly testID: string;
  /** A tap toggles work ↔ warm-up by hand (requirements "Разминка"). */
  readonly onToggle: () => void;
};

/** The first column of a row: its number, or the grey "разм." chip of a warm-up. */
export const SetNumber = ({ setNo, isWarmup, testID, onToggle }: Props) => {
  const { theme } = useTheme();
  const t = useMessages();
  const format = useFormatMessage();
  const label = `${format({ key: MESSAGE_KEY.SetNumber, params: { setNo } })}${isWarmup ? `, ${t(MESSAGE_KEY.SetWarmupChip)}` : ''}`;
  return (
    <TapArea
      testID={testID}
      accessibilityLabel={label}
      onPress={onToggle}
      style={{ width: theme.layout.setNumberWidth, alignItems: 'center' }}
    >
      {isWarmup ? (
        <View
          style={{
            backgroundColor: theme.colors.surfaceRaised,
            borderRadius: theme.radii.chip,
            paddingHorizontal: theme.spacing.xs,
          }}
        >
          <UiText size="caption" weight="semiBold" tone="textSecondary">
            {t(MESSAGE_KEY.SetWarmupChip)}
          </UiText>
        </View>
      ) : (
        <UiText size="label" weight="semiBold" tone="textSecondary">
          {String(setNo)}
        </UiText>
      )}
    </TapArea>
  );
};
