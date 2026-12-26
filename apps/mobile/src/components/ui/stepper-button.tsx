import { useTheme } from '@/lib/theme/use-theme';

import { Icon } from './icon';
import type { IconName } from './icon-shapes';
import { useIsReadOnly } from './read-only';
import { TapArea } from './tap-area';
import { useRepeatPress } from './use-repeat-press';

type Props = {
  readonly icon: IconName;
  readonly accessibilityLabel: string;
  readonly testID: string;
  /** Each step: of a tap, and of every repeat while held (the caller keeps the number). */
  readonly onStep: () => void;
  /** The finger went up, or the system took the touch, after a step: the gesture is complete. */
  readonly onRelease: () => void;
};

const ACTIVATE = 'activate';

/** A ± of the stepper: one step for a tap, faster and faster ones while held; one gesture until release. */
export const StepperButton = ({ icon, accessibilityLabel, testID, onStep, onRelease }: Props) => {
  const { theme } = useTheme();
  const { touch, stepOnce } = useRepeatPress({ onStep, onRelease });
  const { button } = theme.layout.stepper;
  if (useIsReadOnly()) return null;
  return (
    <TapArea
      testID={testID}
      accessibilityLabel={accessibilityLabel}
      // A screen reader's double tap sends no press in and out: it is one step.
      accessibilityActions={[{ name: ACTIVATE, label: accessibilityLabel }]}
      onAccessibilityAction={stepOnce}
      {...touch}
      drawnHeight={button}
      touchDp={theme.touch.actionDp}
      pressedStyle={{ backgroundColor: theme.colors.surface }}
      style={{
        width: button,
        alignItems: 'center',
        borderWidth: theme.layout.border,
        borderColor: theme.colors.line,
        borderRadius: theme.radii.control,
      }}
    >
      <Icon name={icon} color={theme.colors.text} />
    </TapArea>
  );
};
