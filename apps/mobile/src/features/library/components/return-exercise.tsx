import { COMMAND_KIND, COMMAND_SOURCE } from '@tally/shared/commands';
import { LIBRARY_TEST_ID } from '@tally/shared/model';

import { useGesture } from '@/lib/store/use-gesture';

import { ReturnButton } from './return-button';

type Props = { readonly id: string; readonly name: string };

/** «Вернуть» at the end of a row of an exercise that is in the archive by itself. */
export const ReturnExercise = ({ id, name }: Props) => {
  const gesture = useGesture();
  return (
    <ReturnButton
      testID={LIBRARY_TEST_ID.returnExercise(id)}
      name={name}
      onPress={() => {
        gesture({
          kind: COMMAND_KIND.UnarchiveCatalogExercise,
          payload: { exerciseSlug: id },
          source: COMMAND_SOURCE.Ui,
        });
      }}
    />
  );
};
