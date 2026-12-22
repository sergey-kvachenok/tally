import { type KeyboardTypeOptions, View } from 'react-native';

import { useTheme } from '@/lib/theme/use-theme';

import { ICON } from './icon-shapes';
import { LabelRow } from './label-row';
import { NumberField } from './number-field';
import { StepperButton } from './stepper-button';
import { STEP, type StepperRules, useStepperValue } from './use-stepper-value';

type Props = StepperRules & {
  readonly label: string;
  /** What − and + do, for TalkBack. */
  readonly lessLabel: string;
  readonly moreLabel: string;
  readonly keyboardType: KeyboardTypeOptions;
  readonly testID: string;
};

/** A row "label, −, number, +": the number is stepped, held or typed. */
export const Stepper = ({ label, lessLabel, moreLabel, keyboardType, testID, ...rules }: Props) => {
  const { theme } = useTheme();
  const { stepper, hairline } = theme.layout;
  const { text, type, step, finishTyping, settle } = useStepperValue(rules);
  return (
    <LabelRow
      testID={testID}
      label={label}
      style={{ borderBottomWidth: hairline, borderBottomColor: theme.colors.line }}
    >
      <View
        style={{ flexDirection: 'row', alignItems: 'center', gap: stepper.gap, maxWidth: '100%' }}
      >
        <StepperButton
          testID={`${testID}-less`}
          icon={ICON.Minus}
          accessibilityLabel={`${label}: ${lessLabel}`}
          onStep={() => {
            step(STEP.Down);
          }}
          onRelease={settle}
        />
        <NumberField
          testID={`${testID}-field`}
          accessibilityLabel={label}
          value={text}
          onChangeText={type}
          onBlur={finishTyping}
          keyboardType={keyboardType}
        />
        <StepperButton
          testID={`${testID}-more`}
          icon={ICON.Plus}
          accessibilityLabel={`${label}: ${moreLabel}`}
          onStep={() => {
            step(STEP.Up);
          }}
          onRelease={settle}
        />
      </View>
    </LabelRow>
  );
};
