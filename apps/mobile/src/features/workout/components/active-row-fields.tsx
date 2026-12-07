import { MESSAGE_KEY } from '@tally/shared/i18n';
import { EXERCISE_TYPE, WEIGHT_UNIT, type WeightUnit } from '@tally/shared/model';
import { memo, useCallback } from 'react';
import { View } from 'react-native';

import { TapArea, UiText } from '@/components/ui';
import { detectLocale, useMessages } from '@/lib/i18n/use-messages';
import { useTheme } from '@/lib/theme/use-theme';

import {
  ROW_FIELD,
  type RowField,
  rowValuesOf,
  type RowValuesSource,
  stepOfField,
} from '../actions/row-values';
import { useWorkoutContext } from '../hooks/workout-ui-store';
import { formatNumber } from '../lib/format-value';
import { parseDurationInput, parseNumberInput } from '../lib/number-input';
import { formatDuration } from '../lib/stopwatch';
import { Stopwatch } from './stopwatch';
import { ValueStepper } from './value-stepper';

type Props = {
  readonly source: RowValuesSource;
  readonly type: string;
  readonly unit: WeightUnit;
  readonly step: number;
  /** A running stopwatch's start; null = not running. */
  readonly startedAt: string | null;
  readonly testID: string;
};

const formatWeight = (value: number) => formatNumber(detectLocale(), value);
const formatReps = (value: number) => String(value);

/** The middle of the active row: weight and reps steppers, the target time, or the stopwatch. */
export const ActiveRowFields = memo(function ActiveRowFields({
  source,
  type,
  unit,
  step,
  startedAt,
  testID,
}: Props) {
  const { theme } = useTheme();
  const t = useMessages();
  const { actions, ui } = useWorkoutContext();
  const commitWeight = useCallback(
    (v: number | null) => actions.setValue(ROW_FIELD.Weight, v),
    [actions],
  );
  const commitReps = useCallback(
    (v: number | null) => actions.setValue(ROW_FIELD.Reps, v),
    [actions],
  );
  const commitSeconds = useCallback(
    (v: number | null) => actions.setValue(ROW_FIELD.Seconds, v),
    [actions],
  );
  const toggleStepPanel = useCallback(() => {
    ui.setState((s) => ({ stepPanelOpen: !s.stepPanelOpen }));
  }, [ui]);
  const stepper = (
    field: RowField,
    label: string,
    commit: (v: number | null) => void,
    extra: Partial<Parameters<typeof ValueStepper>[0]>,
  ) => {
    const [value, placeholder] = rowValuesOf(source, field);
    return (
      <ValueStepper
        testID={`${testID}-${field}`}
        field={label}
        value={value}
        placeholder={placeholder}
        step={stepOfField(step, field)}
        format={
          field === ROW_FIELD.Seconds
            ? formatDuration
            : field === ROW_FIELD.Weight
              ? formatWeight
              : formatReps
        }
        parse={field === ROW_FIELD.Seconds ? parseDurationInput : parseNumberInput}
        onCommit={commit}
        {...extra}
      />
    );
  };
  const caption = (key: typeof MESSAGE_KEY.SetTimerHint | typeof MESSAGE_KEY.SetTimerRunning) => (
    <UiText size="caption" tone="textSecondary" center>
      {t(key)}
    </UiText>
  );
  if (type === EXERCISE_TYPE.Time) {
    return (
      <View
        style={{
          flex: 1,
          gap: theme.spacing.sm,
          justifyContent: 'center',
          alignItems: startedAt === null ? 'stretch' : 'center',
        }}
      >
        {startedAt === null ? (
          stepper(ROW_FIELD.Seconds, t(MESSAGE_KEY.FieldTime), commitSeconds, {})
        ) : (
          <Stopwatch startedAt={startedAt} testID={`${testID}-stopwatch`} />
        )}
        {caption(startedAt === null ? MESSAGE_KEY.SetTimerHint : MESSAGE_KEY.SetTimerRunning)}
      </View>
    );
  }
  const unitLabel = (
    <TapArea
      testID={`${testID}-unit`}
      accessibilityLabel={t(MESSAGE_KEY.StepSize)}
      onPress={toggleStepPanel}
      style={{ alignItems: 'center' }}
    >
      <UiText size="caption" weight="semiBold" tone="textSecondary">
        {t(unit === WEIGHT_UNIT.Kg ? MESSAGE_KEY.UnitKg : MESSAGE_KEY.UnitLb)}
      </UiText>
    </TapArea>
  );
  return (
    <View style={{ flex: 1, gap: theme.spacing.sm, justifyContent: 'center' }}>
      {stepper(ROW_FIELD.Weight, t(MESSAGE_KEY.FieldWeight), commitWeight, { label: unitLabel })}
      {stepper(ROW_FIELD.Reps, t(MESSAGE_KEY.FieldReps), commitReps, {})}
    </View>
  );
});
