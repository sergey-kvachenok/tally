import {
  resolveSettings,
  type SettingDefaults,
  WEIGHT_STEPS,
  withoutOwnWeightStep,
  withOwnWeightStep,
  withWeightStep,
} from '@tally/shared/exercise';
import { MESSAGE_KEY } from '@tally/shared/i18n';
import type { ExerciseSettings } from '@tally/shared/model';

import { ChoiceChips, FoldRow, OwnChip, takeFocusedField } from '@/components/ui';
import { useFormatMessage } from '@/lib/i18n/use-format-message';
import { useLocale, useMessages } from '@/lib/i18n/use-messages';
import { WEIGHT_UNIT_LABEL } from '@/lib/i18n/unit-labels';
import { readNumber } from '@/lib/number-entry/number-rules';
import { showRefused } from '@/lib/store/show-message';

import { ownStepRules } from '../lib/set-fields';

type Props = {
  readonly settings: ExerciseSettings;
  readonly defaults: SettingDefaults;
  readonly isOpen: boolean;
  readonly onToggle: () => void;
  /** The change to make, on the latest settings; `isChosen`: a step was, and the row folds. */
  readonly onChange: (
    change: <S extends ExerciseSettings>(settings: S) => S,
    isChosen: boolean,
  ) => void;
  readonly testID: string;
};

/** «Шаг веса» (requirements 4.6): the offered steps and an own one, folded into the current one. */
export const WeightStepRow = ({
  settings,
  defaults,
  isOpen,
  onToggle,
  onChange,
  testID,
}: Props) => {
  const t = useMessages();
  const format = useFormatMessage();
  const locale = useLocale();
  const { weightUnit, weightStep, ownWeightStep } = resolveSettings(settings, defaults);
  const unit = t(WEIGHT_UNIT_LABEL[weightUnit]);
  const rules = ownStepRules(weightUnit);
  const write = (step: number) => rules.kind.format(locale, step);
  const usesOwn = settings.usesOwnWeightStep && ownWeightStep !== null;
  const chooseOwn = (step: number) => {
    onChange((now) => withOwnWeightStep(now, step, weightUnit), true);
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
      isLast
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
          onChange((now) => withWeightStep(now, Number(step), weightUnit), true);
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
            else if (ownWeightStep !== null) onChange(withoutOwnWeightStep, false);
            return true;
          }}
        />
      </ChoiceChips>
    </FoldRow>
  );
};
