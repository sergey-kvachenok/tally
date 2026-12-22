import { type KeyboardTypeOptions, View } from 'react-native';

import { useTheme } from '@/lib/theme/use-theme';

import { ICON } from './icon-shapes';
import { NumberField } from './number-field';
import { StepperButton } from './stepper-button';
import { UiText } from './ui-text';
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
  const { row, stepper, hairline } = theme.layout;
  const { text, type, step, finishTyping, settle } = useStepperValue(rules);
  return (
    <View
      testID={testID}
      style={{
        flexDirection: 'row',
        // With a large system font the buttons go under the label instead of crushing it.
        flexWrap: 'wrap',
        alignContent: 'center',
        alignItems: 'center',
        gap: row.gap,
        minHeight: row.minHeight,
        paddingVertical: row.gap,
        borderBottomWidth: hairline,
        borderBottomColor: theme.colors.line,
      }}
    >
      <UiText weight="semiBold" style={{ flexGrow: 1, flexShrink: 1 }}>
        {label}
      </UiText>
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
    </View>
  );
};
