import { exerciseCountMessage, MESSAGE_KEY } from '@tally/shared/i18n';
import { APP_ROUTES, LIBRARY_TEST_ID, type LibraryGroup } from '@tally/shared/model';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo } from 'react';

import { Screen } from '@/components/ui';
import { useFormatMessage } from '@/lib/i18n/use-format-message';
import { useMessages } from '@/lib/i18n/use-messages';

import { GROUP_LABEL } from '../constants';
import { chooseType, unmarkExercise, useTypeFilter } from '../hooks/library-ui-store';
import { useLibrary } from '../hooks/use-library';
import { inGroup, ofType, typesAmong } from '../lib/filter';
import { isMuscleGroup } from '../lib/groups';
import { ExercisesOfType } from './exercises-of-type';
import { GroupHead } from './group-head';
import { TypeRow } from './type-row';

const goBack = (): void => {
  router.back();
};

/** A group (requirements 4.4): its figure, its types and its exercises; cardio, or those without one. */
export const GroupScreen = ({ group }: { readonly group: LibraryGroup }) => {
  const t = useMessages();
  const format = useFormatMessage();
  const library = useLibrary();
  const chosen = useTypeFilter();
  const exercises = useMemo(
    () => (library === null ? null : inGroup(library.exercises, group)),
    [library, group],
  );
  const types = exercises === null ? [] : typesAmong(exercises);
  const isMissing = exercises !== null && chosen !== null && !types.includes(chosen);
  // A type the group does not have gives way to «Все», for the main screen too (as in the prototype),
  // but only by the group the user looks at: one under another tab leaves the choice alone.
  useFocusEffect(
    useCallback(() => {
      if (isMissing) chooseType(null);
    }, [isMissing]),
  );
  // The mark is for the first look at the group, whether or not its row was reached.
  useFocusEffect(useCallback(() => unmarkExercise, []));
  const filter = isMissing ? null : chosen;
  return (
    <Screen
      testID={LIBRARY_TEST_ID.GroupScreen}
      title={t(GROUP_LABEL[group])}
      back={{ label: t(MESSAGE_KEY.Back), onPress: goBack }}
      action={{
        label: t(MESSAGE_KEY.LibraryCreateInGroup),
        onPress: () => {
          router.push(APP_ROUTES.newExercise(isMuscleGroup(group) ? { group } : {}));
        },
      }}
    >
      {exercises === null ? null : (
        <>
          <GroupHead
            group={group}
            count={format(exerciseCountMessage(ofType(exercises, filter).length))}
          />
          {types.length > 1 ? <TypeRow types={types} filter={filter} /> : null}
          <ExercisesOfType exercises={exercises} filter={filter} />
        </>
      )}
    </Screen>
  );
};
