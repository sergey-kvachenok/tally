import { type KeyboardTypeOptions, View } from 'react-native';

import { STEP } from '@/lib/number-entry/step-direction';
import { useTheme } from '@/lib/theme/use-theme';

import { ICON } from './icon-shapes';
import { LabelRow } from './label-row';
import { NumberField } from './number-field';
import { PART_TEST_ID } from './part-test-ids';
import { StepperButton } from './stepper-button';
import { type StepperRules, useStepperValue } from './use-stepper-value';

type Props = StepperRules & {
  readonly label: string;
  /** What − and + do, for TalkBack. */
  readonly lessLabel: string;
  readonly moreLabel: string;
  readonly keyboardType: KeyboardTypeOptions;
  /** The last row of its group has no line under it. */
  readonly isLast?: boolean;
  readonly testID: string;
};

/** Stands for a number that is not there. */
export const NO_NUMBER = '—';

/** A row "label, −, number, +": the number is stepped, held or typed. */
export const Stepper = ({
  label,
  lessLabel,
  moreLabel,
  keyboardType,
  isLast = false,
  testID,
  ...rules
}: Props) => {
  const { theme } = useTheme();
  const { stepper, hairline } = theme.layout;
  const { text, type, step, finishTyping, settle } = useStepperValue(rules);
  return (
    <LabelRow
      testID={testID}
      label={label}
      labelLeast={stepper.labelLeast}
      style={{ borderBottomWidth: isLast ? 0 : hairline, borderBottomColor: theme.colors.line }}
    >
      <View
        style={{ flexDirection: 'row', alignItems: 'center', gap: stepper.gap, maxWidth: '100%' }}
      >
        <StepperButton
          testID={PART_TEST_ID.less(testID)}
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
          placeholder={NO_NUMBER}
          onLeave={finishTyping}
          keyboardType={keyboardType}
        />
        <StepperButton
          testID={PART_TEST_ID.more(testID)}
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
