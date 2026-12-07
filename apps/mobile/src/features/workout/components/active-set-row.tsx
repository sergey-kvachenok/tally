import { EXERCISE_TYPE, SET_STATUS } from '@tally/shared/model';
import { memo, useMemo } from 'react';
import { View } from 'react-native';

import { useRenderProbe } from '@/lib/perf/render-probe';
import { useAppStore, useAppStoreShallow } from '@/lib/store/use-app-store';
import { useTheme } from '@/lib/theme/use-theme';

import { canLog } from '../actions/row-values';
import { useWorkoutContext } from '../hooks/workout-ui-store';
import { selectCardMeta, selectPlaceholder } from '../lib/feed-selectors';
import { ActiveRowFields } from './active-row-fields';
import { CHECK_MODE, type CheckMode, DoneButton } from './done-button';
import { SetNumber } from './set-number';
import { StepPanel } from './step-panel';

type Props = { readonly cardId: string; readonly setId: string; readonly testID: string };

const modeOf = (done: boolean, timed: boolean, running: boolean): CheckMode => {
  if (done) return CHECK_MODE.Save;
  if (!timed) return CHECK_MODE.Log;
  return running ? CHECK_MODE.Running : CHECK_MODE.Start;
};

/** The active row: steppers (or the stopwatch) and the big "✓"; the only reader of the draft. */
export const ActiveSetRow = memo(function ActiveSetRow({ cardId, setId, testID }: Props) {
  useRenderProbe(`ActiveSetRow:${setId}`);
  const { theme } = useTheme();
  const { actions } = useWorkoutContext();
  const set = useAppStore((s) => s.setsById[setId]);
  const draft = useAppStore((s) => (s.draft?.setId === setId ? s.draft : null));
  const meta = useAppStoreShallow(useMemo(() => selectCardMeta(cardId), [cardId]));
  const placeholder = useAppStoreShallow(
    useMemo(() => selectPlaceholder(cardId, setId), [cardId, setId]),
  );
  if (set === undefined || meta === null) return null;
  const timed = meta.type === EXERCISE_TYPE.Time;
  const startedAt = set.status === SET_STATUS.Pending ? set.startedAt : null;
  const source = { draft, placeholder, view: meta };
  const done = set.status === SET_STATUS.Done;
  return (
    <View style={{ gap: theme.spacing.xs }}>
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
        <SetNumber cardId={cardId} setId={setId} testID={`${testID}-number`} />
        <ActiveRowFields
          source={source}
          type={meta.type}
          unit={meta.unit}
          step={meta.step}
          startedAt={startedAt}
          testID={testID}
        />
        <DoneButton
          mode={modeOf(done, timed, startedAt !== null)}
          testID={`${testID}-check`}
          onPress={actions.check}
          disabled={!done && !canLog(meta.type, draft, placeholder)}
        />
      </View>
      {timed ? null : <StepPanel cardId={cardId} />}
    </View>
  );
});
