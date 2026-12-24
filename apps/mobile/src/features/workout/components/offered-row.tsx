import { WORKOUT_TEST_ID } from '@tally/shared/model';
import { memo, useCallback } from 'react';

import { ICON, ListRow } from '@/components/ui';
import { useExerciseRow } from '@/features/library';
import { useRenderProbe } from '@/lib/perf/render-probe';

type Props = {
  readonly id: string;
  /** The synonym a search found it by. */
  readonly synonym: string | null;
  readonly isLast: boolean;
  readonly onPick: (id: string, name: string) => void;
};

/** An exercise of the library that a tap puts into the workout. */
export const OfferedRow = memo(function OfferedRow({ id, synonym, isLast, onPick }: Props) {
  useRenderProbe('OfferedRow');
  const row = useExerciseRow(id, synonym);
  const name = row?.title ?? '';
  const pick = useCallback(() => {
    onPick(id, name);
  }, [id, name, onPick]);
  if (row === null) return null;
  return (
    <ListRow
      testID={WORKOUT_TEST_ID.offered(id)}
      {...row}
      end={ICON.Plus}
      isLast={isLast}
      onPress={pick}
    />
  );
});
