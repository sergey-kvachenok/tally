import { View } from 'react-native';

import { trackTap } from '@/lib/analytics/track-tap';
import { useTheme } from '@/lib/theme/use-theme';

import { TapArea } from './tap-area';
import { UiText } from './ui-text';
import { useRepeatPress } from './use-repeat-press';

type Props = {
  readonly glyph: string;
  readonly accessibilityLabel: string;
  readonly testID: string;
  /** Each step: on press and on every repeat while held (the caller keeps the number). */
  readonly onStep: () => void;
  /** Press began (one haptic) and ended (one commit of the number). */
  readonly onPressStart?: () => void;
  readonly onRelease: () => void;
};

/** A ± of the stepper: 56 dp like every button of the panel, acts on press and repeats faster while held (UI principles). */
export const StepperButton = ({
  glyph,
  accessibilityLabel,
  testID,
  onStep,
  onPressStart,
  onRelease,
}: Props) => {
  const { theme } = useTheme();
  const press = useRepeatPress(onStep);
  const size = theme.touch.actionDp;
  return (
    <TapArea
      testID={testID}
      accessibilityLabel={accessibilityLabel}
      onPressIn={() => {
        trackTap(testID);
        onPressStart?.();
        press.onPressIn();
      }}
      onPressOut={() => {
        press.onPressOut();
        onRelease();
      }}
    >
      <View
        style={{
          width: size,
          height: size,
          borderRadius: theme.radii.button,
          backgroundColor: theme.colors.background,
          borderWidth: theme.layout.hairline,
          borderColor: theme.colors.line,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <UiText size="title" weight="semiBold">
          {glyph}
        </UiText>
      </View>
    </TapArea>
  );
};
