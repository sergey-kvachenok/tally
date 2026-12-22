import { useTheme } from '@/lib/theme/use-theme';

import { Icon } from './icon';
import type { IconName } from './icon-shapes';
import { TapArea } from './tap-area';
import { useRepeatPress } from './use-repeat-press';

type Props = {
  readonly icon: IconName;
  readonly accessibilityLabel: string;
  readonly testID: string;
  /** Each step: on press and on every repeat while held (the caller keeps the number). */
  readonly onStep: () => void;
  /** The finger went up, or the system took the touch: the gesture is complete. */
  readonly onRelease: () => void;
};

const ACTIVATE = 'activate';

/** A ± of the stepper: acts on press and repeats faster while held (one gesture until release). */
export const StepperButton = ({ icon, accessibilityLabel, testID, onStep, onRelease }: Props) => {
  const { theme } = useTheme();
  const press = useRepeatPress(onStep);
  const { button } = theme.layout.stepper;
  const endGesture = () => {
    press.onPressOut();
    onRelease();
  };
  return (
    <TapArea
      testID={testID}
      accessibilityLabel={accessibilityLabel}
      // A screen reader's double tap sends no press in and out: it is one step.
      accessibilityActions={[{ name: ACTIVATE, label: accessibilityLabel }]}
      onAccessibilityAction={() => {
        onStep();
        onRelease();
      }}
      onPressIn={press.onPressIn}
      // A press also ends when the finger slides off the button, and starts again when it slides
      // back: the repetition pauses there. The gesture ends with the touch itself.
      onPressOut={press.onPressOut}
      onTouchEnd={endGesture}
      onTouchCancel={endGesture}
      drawnHeight={button}
      touchDp={theme.touch.actionDp}
      pressedStyle={{ backgroundColor: theme.colors.surface }}
      style={{
        width: button,
        alignItems: 'center',
        borderWidth: theme.layout.border,
        borderColor: theme.colors.text,
        borderRadius: theme.radii.control,
      }}
    >
      <Icon name={icon} color={theme.colors.text} />
    </TapArea>
  );
};
