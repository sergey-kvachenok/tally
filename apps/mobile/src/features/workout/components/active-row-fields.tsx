import { MESSAGE_KEY } from '@tally/shared/i18n';
import { EXERCISE_TYPE, WEIGHT_UNIT } from '@tally/shared/model';
import type { ReactNode } from 'react';
import { View } from 'react-native';

import { TapArea, UiText } from '@/components/ui';
import { detectLocale, useMessages } from '@/lib/i18n/use-messages';
import { useTheme } from '@/lib/theme/use-theme';

import {
  ROW_FIELD,
  type RowField,
  rowValuesOf,
  type RowValuesSource,
} from '../actions/row-actions';
import type { CardView } from '../lib/feed-view';
import { formatNumber } from '../lib/format-value';
import { formatDuration } from '../lib/stopwatch';
import { ValueStepper } from './value-stepper';

type Props = {
  readonly card: CardView;
  readonly source: RowValuesSource;
  /** Seconds of a running stopwatch; null = not running. */
  readonly elapsed: number | null;
  readonly testID: string;
  readonly onStep: (field: RowField, direction: 1 | -1) => void;
  readonly onType: (field: RowField, text: string) => void;
  readonly onUnitPress: () => void;
};

type CaptionKey =
  | typeof MESSAGE_KEY.ColumnReps
  | typeof MESSAGE_KEY.SetTimerHint
  | typeof MESSAGE_KEY.SetTimerRunning;

const shown = (value: number | null, timed: boolean): string =>
  value === null ? '' : timed ? formatDuration(value) : formatNumber(detectLocale(), value);

/** The middle of the active row: weight and reps steppers, the target time, or the stopwatch. */
export const ActiveRowFields = ({ card, source, elapsed, testID, ...on }: Props) => {
  const { theme } = useTheme();
  const t = useMessages();
  const caption = (key: CaptionKey) => (
    <UiText size="caption" tone="textSecondary" center>
      {t(key)}
    </UiText>
  );
  const stepper = (field: RowField, label: string, under?: ReactNode) => {
    const [value, placeholder] = rowValuesOf(source, field);
    return (
      <ValueStepper
        testID={`${testID}-${field}`}
        field={label}
        value={shown(value, field === ROW_FIELD.Seconds)}
        placeholder={shown(placeholder, field === ROW_FIELD.Seconds)}
        onStep={(direction) => {
          on.onStep(field, direction);
        }}
        onSubmit={(text) => {
          on.onType(field, text);
        }}
        label={under}
      />
    );
  };
  const unitLabel = (
    <TapArea
      testID={`${testID}-unit`}
      accessibilityLabel={t(MESSAGE_KEY.StepSize)}
      onPress={on.onUnitPress}
      style={{ alignItems: 'center' }}
    >
      <UiText size="caption" weight="semiBold" tone="textSecondary">
        {t(card.unit === WEIGHT_UNIT.Kg ? MESSAGE_KEY.UnitKg : MESSAGE_KEY.UnitLb)}
      </UiText>
    </TapArea>
  );
  const body =
    card.type !== EXERCISE_TYPE.Time ? (
      <>
        {stepper(ROW_FIELD.Weight, t(MESSAGE_KEY.FieldWeight), unitLabel)}
        {stepper(ROW_FIELD.Reps, t(MESSAGE_KEY.FieldReps), caption(MESSAGE_KEY.ColumnReps))}
      </>
    ) : elapsed === null ? (
      <>
        {stepper(ROW_FIELD.Seconds, t(MESSAGE_KEY.FieldTime))}
        {caption(MESSAGE_KEY.SetTimerHint)}
      </>
    ) : (
      <View style={{ alignItems: 'center' }}>
        <UiText size="display" weight="numbers" testID={`${testID}-stopwatch`}>
          {formatDuration(elapsed)}
        </UiText>
        {caption(MESSAGE_KEY.SetTimerRunning)}
      </View>
    );
  return <View style={{ flex: 1, gap: theme.spacing.sm, justifyContent: 'center' }}>{body}</View>;
};
