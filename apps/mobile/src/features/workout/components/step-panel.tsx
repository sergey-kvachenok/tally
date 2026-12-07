import { MESSAGE_KEY } from '@tally/shared/i18n';
import { WEIGHT_STEPS_KG, WEIGHT_STEPS_LB, WEIGHT_UNIT } from '@tally/shared/model';
import { memo, useMemo } from 'react';
import { View } from 'react-native';

import { Chip, UiText } from '@/components/ui';
import { detectLocale, useMessages } from '@/lib/i18n/use-messages';
import { useAppStoreShallow } from '@/lib/store/use-app-store';
import { useTheme } from '@/lib/theme/use-theme';

import { useWorkoutContext, useWorkoutUi } from '../hooks/workout-ui-store';
import { selectCardMeta } from '../lib/feed-selectors';
import { formatNumber } from '../lib/format-value';

/** Tap on "кг" (kg): the weight step chips of the unit and kg / lb, kept in the exercise for good. */
export const StepPanel = memo(function StepPanel({ cardId }: { readonly cardId: string }) {
  const { theme } = useTheme();
  const t = useMessages();
  const { actions } = useWorkoutContext();
  const open = useWorkoutUi((s) => s.stepPanelOpen);
  const meta = useAppStoreShallow(useMemo(() => selectCardMeta(cardId), [cardId]));
  if (!open || meta === null) return null;
  const steps = meta.unit === WEIGHT_UNIT.Kg ? WEIGHT_STEPS_KG : WEIGHT_STEPS_LB;
  return (
    <View
      testID="step-panel"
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
          testID={`step-panel-step-${String(step)}`}
          label={formatNumber(detectLocale(), step)}
          selected={meta.step === step}
          onPress={() => actions.setStep(cardId, step)}
        />
      ))}
      <View style={{ flex: 1 }} />
      {[WEIGHT_UNIT.Kg, WEIGHT_UNIT.Lb].map((unit) => (
        <Chip
          key={unit}
          testID={`step-panel-unit-${unit}`}
          label={t(unit === WEIGHT_UNIT.Kg ? MESSAGE_KEY.UnitKg : MESSAGE_KEY.UnitLb)}
          selected={meta.unit === unit}
          onPress={() => actions.setExerciseUnit(cardId, unit)}
        />
      ))}
    </View>
  );
});
