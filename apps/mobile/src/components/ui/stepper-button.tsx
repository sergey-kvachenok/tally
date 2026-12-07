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
  readonly onStep: () => void;
};

/** A ± of the stepper: 52 dp, acts on press, repeats faster while held (UI principles). */
export const StepperButton = ({ glyph, accessibilityLabel, testID, onStep }: Props) => {
  const { theme } = useTheme();
  const press = useRepeatPress(onStep);
  const size = theme.touch.stepperDp;
  return (
    <TapArea
      testID={testID}
      accessibilityLabel={accessibilityLabel}
      onPressIn={() => {
        trackTap(testID);
        press.onPressIn();
      }}
      onPressOut={press.onPressOut}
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
