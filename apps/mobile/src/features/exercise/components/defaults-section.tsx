import {
  hasDistance,
  hasWeight,
  isWeightAdded,
  resolveSettings,
  resolveSteps,
  withStepChange,
} from '@tally/shared/exercise';
import { MESSAGE_KEY } from '@tally/shared/i18n';
import { EXERCISE_TEST_ID } from '@tally/shared/model';
import { View } from 'react-native';

import { NumberStepper } from '@/components/number-stepper';
import { Card, Hint, type OpenFold, Section } from '@/components/ui';
import { useMessages } from '@/lib/i18n/use-messages';
import {
  DISTANCE_UNIT_LABEL,
  DISTANCE_UNITS,
  WEIGHT_UNIT_LABEL,
  WEIGHT_UNITS,
} from '@/lib/i18n/unit-labels';
import { REST_RULES } from '@/lib/number-entry/rest-rules';
import { useTheme } from '@/lib/theme/use-theme';

import type { FormRow } from '../constants';
import type { ExerciseFormModel } from '../hooks/use-exercise-form';
import { useSetFieldLooks } from '../hooks/use-set-field-looks';
import { SetEditor } from './set-editor';
import { UnitSwitch } from './unit-switch';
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
  const { weightUnit, distanceUnit, restSec } = resolveSettings(draft, form.defaults);
  const looks = useSetFieldLooks(draft, form.defaults);
  const isWeighted = hasWeight(draft);
  const hints = [
    ...(isWeightAdded(draft) ? [t(MESSAGE_KEY.ExerciseHintAddedWeight)] : []),
    t(MESSAGE_KEY.ExerciseHintSets),
  ];
  return (
    <Section
      title={t(MESSAGE_KEY.ExerciseDefaults)}
      aside={
        isWeighted ? (
          <UnitSwitch
            units={WEIGHT_UNITS}
            labels={WEIGHT_UNIT_LABEL}
            selected={weightUnit}
            onChoose={form.chooseWeightUnit}
          />
        ) : hasDistance(draft) ? (
          <UnitSwitch
            units={DISTANCE_UNITS}
            labels={DISTANCE_UNIT_LABEL}
            selected={distanceUnit}
            onChoose={form.chooseDistanceUnit}
          />
        ) : null
      }
    >
      <View style={{ gap: card.gap }}>
        <Card>
          <SetEditor
            testID={EXERCISE_TEST_ID.Sets}
            sets={draft.sets}
            looks={looks}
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
            onChange={(value) => {
              form.changeRest(value);
              return true;
            }}
            isLast={!isWeighted}
          />
          {isWeighted ? (
            <WeightStepRow
              testID={EXERCISE_TEST_ID.WeightStep}
              steps={resolveSteps(draft, form.defaults)}
              isOpen={fold.open === 'weightStep'}
              onToggle={() => {
                onToggle('weightStep');
              }}
              onChange={(change, isChosen) => {
                form.edit((now) => withStepChange(now, change, weightUnit));
                if (isChosen) fold.fold();
              }}
              isLast
            />
          ) : null}
        </Card>
      </View>
      <Hint>{hints.join(' ')}</Hint>
    </Section>
  );
};
