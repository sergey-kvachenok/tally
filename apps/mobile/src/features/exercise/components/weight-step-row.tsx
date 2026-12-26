import {
  chosenOwnStep,
  chosenStep,
  NO_OWN_STEP,
  type StepChange,
  stepInUse,
  type StepsInUnit,
  WEIGHT_STEPS,
} from '@tally/shared/exercise';
import { MESSAGE_KEY } from '@tally/shared/i18n';

import { ChoiceChips, FoldRow, OwnChip, takeFocusedField } from '@/components/ui';
import { useFormatMessage } from '@/lib/i18n/use-format-message';
import { useLocale, useMessages } from '@/lib/i18n/use-messages';
import { WEIGHT_UNIT_LABEL } from '@/lib/i18n/unit-labels';
import { readNumber } from '@/lib/number-entry/number-rules';
import { showRefused } from '@/lib/store/show-message';

import { ownStepRules } from '../lib/set-fields';

type Props = {
  readonly steps: StepsInUnit;
  readonly isOpen: boolean;
  readonly onToggle: () => void;
  /** `isChosen`: a step was, and the row folds. */
  readonly onChange: (change: StepChange, isChosen: boolean) => void;
  /** The last row of its group has no line under it. */
  readonly isLast?: boolean;
  readonly testID: string;
};

/** «Шаг веса» (requirements 4.6, 5.2): the offered steps and an own one, folded into the current one. */
export const WeightStepRow = ({
  steps,
  isOpen,
  onToggle,
  onChange,
  isLast = false,
  testID,
}: Props) => {
  const t = useMessages();
  const format = useFormatMessage();
  const locale = useLocale();
  const { weightUnit, ownWeightStep } = steps;
  const weightStep = stepInUse(steps);
  const unit = t(WEIGHT_UNIT_LABEL[weightUnit]);
  const rules = ownStepRules(weightUnit);
  const write = (step: number) => rules.kind.format(locale, step);
  const usesOwn = steps.usesOwnWeightStep && ownWeightStep !== null;
  const chooseOwn = (step: number) => {
    onChange(chosenOwnStep(step), true);
  };
  return (
    <FoldRow
      testID={testID}
      title={t(MESSAGE_KEY.WeightStep)}
      openTitle={format({ key: MESSAGE_KEY.WeightStepIn, params: { unit } })}
      value={format({
        key: MESSAGE_KEY.WeightStepValue,
        params: { step: write(weightStep), unit },
      })}
      isOpen={isOpen}
      onToggle={onToggle}
      isLast={isLast}
    >
      <ChoiceChips
        testID={testID}
        choices={WEIGHT_STEPS[weightUnit].map((step) => ({
          value: String(step),
          label: write(step),
        }))}
        selected={usesOwn ? null : String(weightStep)}
        onChoose={(step) => {
          if (!takeFocusedField()) return;
          onChange(chosenStep(Number(step)), true);
        }}
      >
        <OwnChip
          testID={`${testID}-own`}
          value={ownWeightStep === null ? null : write(ownWeightStep)}
          emptyLabel={t(MESSAGE_KEY.Own)}
          label={t(MESSAGE_KEY.WeightStepOwn)}
          placeholder={t(MESSAGE_KEY.WeightStepPlaceholder)}
          keyboardType={rules.kind.keyboardType}
          width="narrow"
          selected={usesOwn}
          onChoose={() => {
            if (ownWeightStep !== null) chooseOwn(ownWeightStep);
          }}
          onTyped={(text) => {
            const typed = readNumber(rules, text, locale);
            if (!typed.ok) {
              showRefused(typed.message);
              return false;
            }
            if (typed.value !== null) chooseOwn(typed.value);
            else if (ownWeightStep !== null) onChange(NO_OWN_STEP, false);
            return true;
          }}
        />
      </ChoiceChips>
    </FoldRow>
  );
};
