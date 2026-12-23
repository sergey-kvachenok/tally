import { LIBRARY_TEST_ID } from '@tally/shared/model';
import { memo } from 'react';

import { ListRow } from '@/components/ui';
import { useMessages } from '@/lib/i18n/use-messages';
import { useRenderProbe } from '@/lib/perf/render-probe';

import { TYPE_ICON, TYPE_LABEL } from '../constants';
import { useExerciseField } from '../hooks/use-library';

type Props = {
  readonly id: string;
  /** The synonym a search found it by. */
  readonly synonym: string | null;
  readonly isLast: boolean;
};

/** An exercise in a list: the icon of its type and its name. */
export const ExerciseRow = memo(function ExerciseRow({ id, synonym, isLast }: Props) {
  useRenderProbe('ExerciseRow');
  const t = useMessages();
  const name = useExerciseField(id, 'name');
  const type = useExerciseField(id, 'type');
  if (name === undefined || type === undefined) return null;
  const said = [name, synonym, t(TYPE_LABEL[type])];
  return (
    <ListRow
      testID={LIBRARY_TEST_ID.exercise(id)}
      icon={TYPE_ICON[type]}
      title={name}
      note={synonym ?? undefined}
      isLast={isLast}
      accessibilityLabel={said.filter((text) => text !== null).join(', ')}
    />
  );
});
