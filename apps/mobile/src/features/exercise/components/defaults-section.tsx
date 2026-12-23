import { hasWeight, resolveSettings } from '@tally/shared/exercise';
import { MESSAGE_KEY } from '@tally/shared/i18n';
import { EXERCISE_TEST_ID, EXERCISE_TYPE } from '@tally/shared/model';
import { View } from 'react-native';

import { NumberStepper } from '@/components/number-stepper';
import { Card, type OpenFold, Section, Switch, takeFocusedField, UiText } from '@/components/ui';
import { useMessages } from '@/lib/i18n/use-messages';
import { WEIGHT_UNIT_LABEL, WEIGHT_UNITS } from '@/lib/i18n/unit-labels';
import { REST_RULES } from '@/lib/number-entry/rest-rules';
import { useTheme } from '@/lib/theme/use-theme';

import type { FormRow } from '../constants';
import type { ExerciseFormModel } from '../hooks/use-exercise-form';
import { SetEditor } from './set-editor';
import { WeightStepRow } from './weight-step-row';

type Props = {
  readonly form: ExerciseFormModel;
  readonly fold: OpenFold<FormRow>;
  readonly onToggle: (row: FormRow) => void;
};

/** «По умолчанию»: the unit, the planned sets, the rest and the weight step. */
export const DefaultsSection = ({ form, fold, onToggle }: Props) => {
  const t = useMessages();
  const { card } = useTheme().theme.layout;
  const { draft, openSet, isRestEmpty } = form.state;
  const { weightUnit, weightStep, restSec } = resolveSettings(draft, form.defaults);
  const isWeighted = hasWeight(draft.type);
  const hints = [
    ...(draft.type === EXERCISE_TYPE.Bodyweight ? [t(MESSAGE_KEY.ExerciseHintAddedWeight)] : []),
    t(MESSAGE_KEY.ExerciseHintSets),
  ];
  return (
    <Section
      title={t(MESSAGE_KEY.ExerciseDefaults)}
      aside={
        isWeighted ? (
          <Switch
            testID={EXERCISE_TEST_ID.Units}
            label={t(MESSAGE_KEY.Units)}
            choices={WEIGHT_UNITS.map((value) => ({ value, label: t(WEIGHT_UNIT_LABEL[value]) }))}
            selected={weightUnit}
            onChoose={(unit) => {
              if (takeFocusedField()) form.chooseUnit(unit);
            }}
          />
        ) : null
      }
    >
      <View style={{ gap: card.gap }}>
        <Card>
          <SetEditor
            testID={EXERCISE_TEST_ID.Sets}
            sets={draft.sets}
            type={draft.type}
            weightUnit={weightUnit}
            weightStep={weightStep}
            open={openSet}
            onOpen={form.sets.openSet}
            onChange={form.sets.changeSet}
            onAdd={form.sets.addSet}
            onRemove={form.sets.removeSet}
          />
        </Card>
        <Card>
          <NumberStepper
            testID={EXERCISE_TEST_ID.Rest}
            label={t(MESSAGE_KEY.Rest)}
            rules={REST_RULES}
            value={isRestEmpty ? null : restSec}
            onChange={form.changeRest}
            isLast={!isWeighted}
          />
          {isWeighted ? (
            <WeightStepRow
              testID={EXERCISE_TEST_ID.WeightStep}
              settings={draft}
              defaults={form.defaults}
              isOpen={fold.open === 'weightStep'}
              onToggle={() => {
                onToggle('weightStep');
              }}
              onChange={(change, isChosen) => {
                form.edit(change);
                if (isChosen) fold.fold();
              }}
            />
          ) : null}
        </Card>
      </View>
      <UiText size="caption" tone="textSecondary" style={{ marginBottom: card.hintBottom }}>
        {hints.join(' ')}
      </UiText>
    </Section>
  );
};
