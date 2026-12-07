import { MESSAGE_KEY } from '@tally/shared/i18n';
import { WEIGHT_STEPS_KG, WEIGHT_STEPS_LB, WEIGHT_UNIT } from '@tally/shared/model';
import { View } from 'react-native';

import { Chip, UiText } from '@/components/ui';
import { detectLocale, useMessages } from '@/lib/i18n/use-messages';
import { useTheme } from '@/lib/theme/use-theme';

import type { WorkoutActions } from '../actions/workout-actions';
import type { CardView } from '../lib/feed-view';
import { formatNumber } from '../lib/format-value';

type Props = { readonly card: CardView; readonly actions: WorkoutActions; readonly testID: string };

/** Tap on "кг": the weight step chips of the unit and kg / lb, kept in the exercise for good. */
export const StepPanel = ({ card, actions, testID }: Props) => {
  const { theme } = useTheme();
  const t = useMessages();
  const locale = detectLocale();
  const steps = card.unit === WEIGHT_UNIT.Kg ? WEIGHT_STEPS_KG : WEIGHT_STEPS_LB;
  return (
    <View
      testID={testID}
      style={{
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        columnGap: theme.spacing.xs,
        backgroundColor: theme.colors.surface,
        borderRadius: theme.radii.card,
        paddingHorizontal: theme.spacing.sm,
      }}
    >
      <UiText size="caption" tone="textSecondary">
        {t(MESSAGE_KEY.StepSize)}
      </UiText>
      {steps.map((step) => (
        <Chip
          key={step}
          testID={`${testID}-step-${String(step)}`}
          label={formatNumber(locale, step)}
          selected={card.step === step}
          onPress={() => actions.setStep(card, step)}
        />
      ))}
      <View style={{ flex: 1 }} />
      {[WEIGHT_UNIT.Kg, WEIGHT_UNIT.Lb].map((unit) => (
        <Chip
          key={unit}
          testID={`${testID}-unit-${unit}`}
          label={t(unit === WEIGHT_UNIT.Kg ? MESSAGE_KEY.UnitKg : MESSAGE_KEY.UnitLb)}
          selected={card.unit === unit}
          onPress={() => actions.setExerciseUnit(card, unit)}
        />
      ))}
    </View>
  );
};
