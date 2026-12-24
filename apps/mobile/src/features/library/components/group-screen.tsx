import type { Group } from '@tally/shared/exercise';
import { exerciseCountMessage, MESSAGE_KEY } from '@tally/shared/i18n';
import { APP_ROUTES, type GroupKey, LIBRARY_TEST_ID, TAB } from '@tally/shared/model';
import { Redirect, router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { Screen } from '@/components/ui';
import { useFormatMessage } from '@/lib/i18n/use-format-message';
import { useMessages } from '@/lib/i18n/use-messages';

import { chooseType, unmarkExercise, useTypeFilter } from '../hooks/library-ui-store';
import { useGroupName } from '../hooks/use-group-name';
import { useLibrary, useListGroup } from '../hooks/use-library';
import { isGroup, listIn, ofType, typesAmong } from '../lib/filter';
import { ExercisesOfType } from './exercises-of-type';
import { GroupHead } from './group-head';
import { GroupMenu, type OverGroup } from './group-menu';
import { TypeRow } from './type-row';

const goBack = (): void => {
  router.back();
};

/** A group (requirements 4.4): its picture, its types and its exercises; cardio, or those without one. */
const OpenGroup = ({ group }: { readonly group: Group }) => {
  const t = useMessages();
  const nameOf = useGroupName();
  const format = useFormatMessage();
  const library = useLibrary();
  const chosen = useTypeFilter();
  const [open, setOpen] = useState<OverGroup>(null);
  const exercises = library === null ? null : (listIn(library, group.key)?.exercises ?? []);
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
      title={nameOf(group)}
      back={{ label: t(MESSAGE_KEY.Back), onPress: goBack }}
      action={{
        label: t(MESSAGE_KEY.LibraryCreateInGroup),
        onPress: () => {
          router.push(APP_ROUTES.newExercise(isGroup(group) ? { group: group.key } : {}));
        },
      }}
      {...(isGroup(group)
        ? {
            menu: {
              label: t(MESSAGE_KEY.MenuOpen),
              onPress: () => {
                setOpen('menu');
              },
            },
          }
        : {})}
    >
      {exercises === null ? null : (
        <>
          <GroupHead
            group={group}
            count={format(exerciseCountMessage(ofType(exercises, filter).length))}
          />
          {types.length > 1 ? <TypeRow types={types} filter={filter} /> : null}
          <ExercisesOfType exercises={exercises} filter={filter} />
          <GroupMenu group={group} count={exercises.length} open={open} onOpen={setOpen} />
        </>
      )}
    </Screen>
  );
};

/** The screen of a group by what a link names it; the library when it has no such group. */
export const GroupScreen = ({ groupKey }: { readonly groupKey: GroupKey }) => {
  const group = useListGroup(groupKey);
  if (group === undefined || group.isArchived)
    return <Redirect href={APP_ROUTES.tab(TAB.Library)} />;
  return <OpenGroup group={group} />;
};
