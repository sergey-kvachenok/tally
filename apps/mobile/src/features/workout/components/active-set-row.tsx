import { EXERCISE_TYPE, SET_STATUS, type WorkoutDraft } from '@tally/shared/model';
import { View } from 'react-native';

import { useTheme } from '@/lib/theme/use-theme';

import { ROW_FIELD, type RowField, rowValuesOf } from '../actions/row-actions';
import { CLOCK_TICK_MS } from '../constants';
import { useNow } from '../hooks/use-now';
import { useTimedSignals } from '../hooks/use-timed-signals';
import type { CardView, SetRowView } from '../lib/feed-view';
import { elapsedSec } from '../lib/stopwatch';
import { ActiveRowFields } from './active-row-fields';
import { CHECK_MODE, type CheckMode, DoneButton } from './done-button';
import { SetNumber } from './set-number';

type Props = {
  readonly card: CardView;
  readonly row: SetRowView;
  readonly draft: WorkoutDraft | null;
  readonly testID: string;
  readonly onCheck: () => void;
  readonly onStep: (field: RowField, direction: 1 | -1) => void;
  readonly onType: (field: RowField, text: string) => void;
  readonly onToggleWarmup: () => void;
  /** Tap on the unit under the weight: the step and kg / lb panel. */
  readonly onUnitPress: () => void;
};

const modeOf = (done: boolean, timed: boolean, elapsed: number | null): CheckMode => {
  if (done) return CHECK_MODE.Save;
  if (!timed) return CHECK_MODE.Log;
  return elapsed === null ? CHECK_MODE.Start : CHECK_MODE.Running;
};

/** The active row: two lines of steppers (or the stopwatch) and the big "✓" beside them. */
export const ActiveSetRow = ({ card, row, draft, testID, ...on }: Props) => {
  const { theme } = useTheme();
  const timed = card.type === EXERCISE_TYPE.Time;
  const startedAt = row.set.status === SET_STATUS.Pending ? row.set.startedAt : null;
  const now = useNow(CLOCK_TICK_MS, startedAt !== null);
  const elapsed = startedAt === null ? null : elapsedSec(startedAt, now);
  const source = { draft, placeholder: row.placeholder, view: card };
  const [target, targetPlaceholder] = rowValuesOf(source, ROW_FIELD.Seconds);
  useTimedSignals(elapsed, target ?? targetPlaceholder);
  return (
    <View
      testID={testID}
      style={{
        flexDirection: 'row',
        alignItems: 'stretch',
        gap: theme.spacing.xs,
        backgroundColor: theme.colors.surface,
        borderRadius: theme.radii.card,
        padding: theme.spacing.xs,
      }}
    >
      <SetNumber
        setNo={row.set.setNo}
        isWarmup={row.isWarmup}
        testID={`${testID}-number`}
        onToggle={on.onToggleWarmup}
      />
      <ActiveRowFields
        card={card}
        source={source}
        elapsed={elapsed}
        testID={testID}
        onStep={on.onStep}
        onType={on.onType}
        onUnitPress={on.onUnitPress}
      />
      <DoneButton
        mode={modeOf(row.set.status === SET_STATUS.Done, timed, elapsed)}
        testID={`${testID}-check`}
        onPress={on.onCheck}
      />
    </View>
  );
};
