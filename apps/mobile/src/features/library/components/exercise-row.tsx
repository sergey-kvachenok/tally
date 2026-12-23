import { APP_ROUTES, LIBRARY_TEST_ID } from '@tally/shared/model';
import { router } from 'expo-router';
import { memo, useCallback } from 'react';
import { Keyboard } from 'react-native';

import { ListRow, type ShownView } from '@/components/ui';
import { useMessages } from '@/lib/i18n/use-messages';
import { useRenderProbe } from '@/lib/perf/render-probe';

import { TYPE_ICON, TYPE_LABEL } from '../constants';
import { unmarkExercise, useIsMarked } from '../hooks/library-ui-store';
import { useExerciseField } from '../hooks/use-library';

type Props = {
  readonly id: string;
  /** The synonym a search found it by. */
  readonly synonym: string | null;
  readonly isLast: boolean;
  /** The row is marked, and its mark has its place. */
  readonly onMarkShown: (mark: ShownView) => void;
};

/** An exercise in a list: the icon of its type and its name. A tap on the user's own opens its form. */
export const ExerciseRow = memo(function ExerciseRow({ id, synonym, isLast, onMarkShown }: Props) {
  useRenderProbe('ExerciseRow');
  const t = useMessages();
  const name = useExerciseField(id, 'name');
  const type = useExerciseField(id, 'type');
  const isOwn = useExerciseField(id, 'isOwn');
  const isMarked = useIsMarked(id);
  const open = useCallback(() => {
    Keyboard.dismiss();
    router.push(APP_ROUTES.exercise(id));
  }, [id]);
  if (name === undefined || type === undefined) return null;
  const said = [name, synonym, t(TYPE_LABEL[type])];
  return (
    <ListRow
      testID={LIBRARY_TEST_ID.exercise(id)}
      icon={TYPE_ICON[type]}
      title={name}
      note={synonym ?? undefined}
      isLast={isLast}
      onPress={isOwn === true ? open : undefined}
      onMarkEnd={isMarked ? unmarkExercise : undefined}
      onMarkShown={onMarkShown}
      accessibilityLabel={said.filter((text) => text !== null).join(', ')}
    />
  );
});
