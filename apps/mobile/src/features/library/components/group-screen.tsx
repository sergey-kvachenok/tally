import type { Group } from '@tally/shared/exercise';
import { exerciseCountMessage, MESSAGE_KEY } from '@tally/shared/i18n';
import { APP_ROUTES, type GroupKey, LIBRARY_TEST_ID, TAB } from '@tally/shared/model';
import { Redirect, router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { Footer, ICON, InfoBox, PrimaryButton, Screen } from '@/components/ui';
import { useFormatMessage } from '@/lib/i18n/use-format-message';
import { useMessages } from '@/lib/i18n/use-messages';
import { useTabBarPlaceTaken } from '@/lib/navigation/tab-bar-place';
import { useBackTo } from '@/lib/navigation/use-back-to';
import { useTheme } from '@/lib/theme/use-theme';

import { unmarkExercise } from '../hooks/library-ui-store';
import { useGroupGestures } from '../hooks/use-group-gestures';
import { useGroupName } from '../hooks/use-group-name';
import { useGroupTypes } from '../hooks/use-group-types';
import { useLibrary, useListGroup } from '../hooks/use-library';
import { useOneAtATime } from '../hooks/use-one-at-a-time';
import { isGroup, listIn, ofType } from '../lib/filter';
import { ExercisesOfType } from './exercises-of-type';
import { GroupHead } from './group-head';
import { GroupMenu, type OverGroup } from './group-menu';
import { TypeRow } from './type-row';

const NOTHING = [] as const;

/** Why the group is only looked at (requirements 4.9). */
const ArchivedHint = () => {
  const t = useMessages();
  const { outside, bottom } = useTheme().theme.layout.infoBox;
  return (
    <InfoBox
      testID={LIBRARY_TEST_ID.GroupArchived}
      icon={ICON.Box}
      text={t(MESSAGE_KEY.GroupArchivedHint)}
      style={{ marginHorizontal: outside, marginBottom: bottom }}
    />
  );
};

/**
 * A group (requirements 4.4): its picture, its types and its exercises; cardio, or those without one. One
 * in the archive is only looked at, and its button is in the place of the tab bar (4.9): with that and the
 * explanation a large system font leaves no room for a list, so there the head scrolls with it.
 */
const GroupOf = ({ group }: { readonly group: Group }) => {
  const { key, isArchived } = group;
  const t = useMessages();
  const nameOf = useGroupName();
  const format = useFormatMessage();
  const library = useLibrary();
  const { bringBack } = useGroupGestures();
  const oneAtATime = useOneAtATime();
  const [open, setOpen] = useState<OverGroup>(null);
  const goBack = useBackTo(isArchived ? APP_ROUTES.archive() : APP_ROUTES.tab(TAB.Library));
  useTabBarPlaceTaken(isArchived);
  const exercises = (library === null ? undefined : listIn(library, key)?.exercises) ?? NOTHING;
  const { types, filter } = useGroupTypes(exercises, library !== null);
  // The mark is for the first look at the group, whether or not its row was reached.
  useFocusEffect(useCallback(() => unmarkExercise, []));
  const action = {
    label: t(MESSAGE_KEY.LibraryCreateInGroup),
    onPress: () => {
      router.push(APP_ROUTES.newExercise(isGroup(group) ? { group: key } : {}));
    },
  };
  const menu = {
    label: t(MESSAGE_KEY.MenuOpen),
    onPress: () => {
      setOpen('menu');
    },
  };
  const head = (
    <>
      <GroupHead
        group={group}
        count={format(exerciseCountMessage(ofType(exercises, filter).length))}
      />
      {isArchived ? <ArchivedHint /> : null}
      {types.length > 1 ? <TypeRow types={types} filter={filter} /> : null}
    </>
  );
  return (
    <Screen
      testID={LIBRARY_TEST_ID.GroupScreen}
      title={nameOf(group)}
      back={{ label: t(MESSAGE_KEY.Back), onPress: goBack }}
      {...(isArchived ? {} : { action })}
      {...(isArchived || !isGroup(group) ? {} : { menu })}
    >
      {library === null ? null : (
        <>
          {isArchived ? null : head}
          <ExercisesOfType
            exercises={exercises}
            filter={filter}
            rows={isArchived ? 'muted' : 'live'}
            head={isArchived ? head : undefined}
          />
        </>
      )}
      {isArchived ? (
        <Footer>
          <PrimaryButton
            testID={LIBRARY_TEST_ID.ReturnGroup}
            label={t(MESSAGE_KEY.GroupReturn)}
            onPress={() => {
              oneAtATime(() => {
                bringBack(key);
              });
            }}
          />
        </Footer>
      ) : (
        <GroupMenu group={group} count={exercises.length} open={open} onOpen={setOpen} />
      )}
    </Screen>
  );
};

/** The screen of a group by what a link names it; the library when it has no such group. */
export const GroupScreen = ({ groupKey }: { readonly groupKey: GroupKey }) => {
  const group = useListGroup(groupKey);
  if (group === undefined) return <Redirect href={APP_ROUTES.tab(TAB.Library)} />;
  return <GroupOf group={group} />;
};
