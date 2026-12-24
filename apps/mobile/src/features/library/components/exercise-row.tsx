import { APP_ROUTES, LIBRARY_TEST_ID } from '@tally/shared/model';
import { router } from 'expo-router';
import { memo, useCallback } from 'react';
import { Keyboard } from 'react-native';

import { ListRow, type ShownView } from '@/components/ui';
import { useRenderProbe } from '@/lib/perf/render-probe';

import { unmarkExercise, useIsMarked } from '../hooks/library-ui-store';
import { useExerciseRow } from '../hooks/use-exercise-row';
import { ReturnExercise } from './return-exercise';

/** A row outside the archive, of a group in the archive, or of an exercise that is there by itself. */
export type RowKind = 'live' | 'muted' | 'archived';

type Props = {
  readonly id: string;
  /** The synonym a search found it by. */
  readonly synonym: string | null;
  readonly kind: RowKind;
  readonly isLast: boolean;
  /** The row is marked, and its mark has its place. */
  readonly onMarkShown: (mark: ShownView) => void;
};

/** An exercise in a list: the icon of its type and its name. A tap opens its form. */
export const ExerciseRow = memo(function ExerciseRow({
  id,
  synonym,
  kind,
  isLast,
  onMarkShown,
}: Props) {
  useRenderProbe('ExerciseRow');
  const row = useExerciseRow(id, synonym);
  const isMarked = useIsMarked(id);
  const open = useCallback(() => {
    Keyboard.dismiss();
    router.push(APP_ROUTES.exercise(id));
  }, [id]);
  if (row === null) return null;
  return (
    <ListRow
      testID={LIBRARY_TEST_ID.exercise(id)}
      {...row}
      isMuted={kind !== 'live'}
      aside={kind === 'archived' ? <ReturnExercise id={id} name={row.title} /> : undefined}
      isLast={isLast}
      onPress={open}
      onMarkEnd={isMarked ? unmarkExercise : undefined}
      onMarkShown={onMarkShown}
    />
  );
});
