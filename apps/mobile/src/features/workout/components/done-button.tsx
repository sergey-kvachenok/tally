import { MESSAGE_KEY } from '@tally/shared/i18n';
import { View } from 'react-native';

import { CheckMark, TapArea, UiText } from '@/components/ui';
import { useMessages } from '@/lib/i18n/use-messages';
import { useTheme } from '@/lib/theme/use-theme';

export const CHECK_MODE = { Log: 'log', Start: 'start', Running: 'running', Save: 'save' } as const;
export type CheckMode = (typeof CHECK_MODE)[keyof typeof CHECK_MODE];

type Props = {
  readonly mode: CheckMode;
  readonly testID: string;
  readonly onPress: () => void;
  /** Nothing to record yet (no value, no placeholder): shown, not pressable. */
  readonly disabled: boolean;
};

const LABEL = {
  [CHECK_MODE.Log]: MESSAGE_KEY.SetCheck,
  [CHECK_MODE.Start]: MESSAGE_KEY.SetStartTimer,
  [CHECK_MODE.Running]: MESSAGE_KEY.SetCheck,
  [CHECK_MODE.Save]: MESSAGE_KEY.SetSave,
} as const;

/** The one big "✓" of the active row, the height of both lines (≥ 56 dp); "Save" on a done row. */
export const DoneButton = ({ mode, testID, onPress, disabled }: Props) => {
  const { theme } = useTheme();
  const t = useMessages();
  const running = mode === CHECK_MODE.Running;
  const ground = disabled
    ? theme.colors.surfaceRaised
    : running
      ? theme.colors.text
      : theme.colors.accent;
  const mark = disabled
    ? theme.colors.textSecondary
    : running
      ? theme.colors.background
      : theme.colors.onAccent;
  return (
    <TapArea
      testID={testID}
      accessibilityLabel={t(LABEL[mode])}
      accessibilityState={{ disabled }}
      {...(disabled ? {} : { onPress })}
      style={{ alignSelf: 'stretch' }}
    >
      <View
        style={{
          flex: 1,
          minHeight: theme.touch.actionDp,
          width: theme.layout.checkWidth,
          borderRadius: theme.radii.button,
          backgroundColor: ground,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {mode === CHECK_MODE.Save ? (
          <UiText size="caption" weight="bold" tone="onAccent">
            {t(MESSAGE_KEY.SetSave)}
          </UiText>
        ) : (
          <CheckMark color={mark} />
        )}
      </View>
    </TapArea>
  );
};
