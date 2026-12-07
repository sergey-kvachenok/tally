import { EXERCISE_TYPE, SET_STATUS } from '@tally/shared/model';

import { useAppStore, useAppStoreShallow } from '@/lib/store/use-app-store';

import { CLOCK_TICK_MS } from '../constants';
import { selectActiveRow, selectCardMeta } from '../lib/feed-selectors';
import { useNow } from '../hooks/use-now';
import { useTimedSignals } from '../hooks/use-timed-signals';
import { elapsedSec } from '../lib/stopwatch';

const NO_CARD = '';

/** Screen-level signals of a running timed set: they work with its card folded too. */
export const TimedSignals = () => {
  const active = useAppStoreShallow(selectActiveRow);
  const meta = useAppStoreShallow(selectCardMeta(active?.cardId ?? NO_CARD));
  const set = useAppStore((s) => (active === null ? undefined : s.setsById[active.setId]));
  const target = useAppStore((s) =>
    active === null ? null : s.draft?.setId === active.setId ? s.draft.seconds : null,
  );
  const startedAt =
    meta?.type === EXERCISE_TYPE.Time && set?.status === SET_STATUS.Pending ? set.startedAt : null;
  return startedAt === null ? null : (
    <SignalTicker startedAt={startedAt} targetSec={target ?? set?.plannedSeconds ?? null} />
  );
};

const SignalTicker = ({
  startedAt,
  targetSec,
}: {
  readonly startedAt: string;
  readonly targetSec: number | null;
}) => {
  const now = useNow(CLOCK_TICK_MS);
  useTimedSignals(elapsedSec(startedAt, now), targetSec);
  return null;
};
