import type { Group } from '@tally/shared/exercise';
import { MESSAGE_KEY } from '@tally/shared/i18n';
import { APP_ROUTES, WORKOUT_TEST_ID } from '@tally/shared/model';
import { router } from 'expo-router';
import { useCallback, useContext, useMemo, useState } from 'react';

import {
  ICON,
  LinkButton,
  ListSheet,
  OneAtATimeContext,
  SearchField,
  UiText,
} from '@/components/ui';
import {
  CreateNamed,
  EmptyList,
  type FoundExercise,
  isSearch,
  type Library,
  ListSectionEnd,
  ListSectionTitle,
  search,
  useGroupName,
  useLibrary,
} from '@/features/library';
import { useMessages } from '@/lib/i18n/use-messages';

import { useEnterWorkout } from '../hooks/use-enter-workout';
import { useFolds } from '../hooks/use-folds';
import { offeredIn, offeredLists } from '../lib/offered';
import { OfferedGroup } from './offered-group';
import { OfferedRow } from './offered-row';

type Section = {
  readonly group: Group;
  /** How many exercises it has, folded ones too. */
  readonly count: number;
  readonly data: readonly FoundExercise[];
};

const NOTHING: readonly FoundExercise[] = [];
const idOf = ({ id }: FoundExercise): string => id;

type Props = { readonly workoutId: string; readonly onClose: () => void };

/**
 * «Добавить упражнение» (requirements 5.5): the groups of the library, folded, or what a search finds in
 * them. A tap puts the exercise into the workout and closes the sheet; «Создать «…»» leaves it for the form
 * of a new one.
 */
const Offered = ({ library, workoutId, onClose }: Props & { readonly library: Library }) => {
  const t = useMessages();
  const nameOf = useGroupName();
  const { add } = useEnterWorkout(workoutId);
  // The sheet goes away under the finger: a second fast tap is not for the workout.
  const oneAtATime = useContext(OneAtATimeContext);
  const [query, setQuery] = useState('');
  // The keyboard comes for a field of a window that is on the screen.
  const [isShown, setShown] = useState(false);
  const isSearching = isSearch(query);
  const lists = useMemo(() => offeredLists(library), [library]);
  const folds = useFolds(lists.map(({ group }) => group.key));
  const sections: readonly Section[] = isSearching
    ? search(offeredIn(library), query).map(({ group, found }) => ({
        group,
        count: found.length,
        data: found,
      }))
    : lists.map(({ group, exercises }) => ({
        group,
        count: exercises.length,
        data: folds.isOpen(group.key)
          ? exercises.map(({ id }) => ({ id, synonym: null }))
          : NOTHING,
      }));
  const pick = useCallback(
    (id: string, name: string) => {
      oneAtATime(() => {
        if (add(id, name)) onClose();
      });
    },
    [add, onClose, oneAtATime],
  );
  const create = (name: string) => {
    oneAtATime(() => {
      onClose();
      router.push(APP_ROUTES.newWorkoutExercise({ workoutId, name }));
    });
  };
  return (
    <ListSheet<FoundExercise, Section>
      testID={WORKOUT_TEST_ID.AddSheet}
      closeLabel={t(MESSAGE_KEY.Cancel)}
      onClose={onClose}
      onShown={() => {
        setShown(true);
      }}
      hasField
      header={
        <>
          <UiText size="sheetTitle" weight="heading" heading>
            {t(MESSAGE_KEY.WorkoutAddTitle)}
          </UiText>
          <SearchField
            testID={WORKOUT_TEST_ID.AddSearch}
            place="sheet"
            value={query}
            onChangeText={setQuery}
            label={t(MESSAGE_KEY.LibrarySearch)}
            clearLabel={t(MESSAGE_KEY.LibrarySearchClear)}
            autoFocus={isShown}
          />
          {isSearching ? null : (
            <LinkButton
              testID={WORKOUT_TEST_ID.FoldAll}
              label={t(folds.isAllOpen ? MESSAGE_KEY.FoldAll : MESSAGE_KEY.UnfoldAll)}
              icon={folds.isAllOpen ? ICON.Fold : ICON.Unfold}
              onPress={folds.toggleAll}
            />
          )}
        </>
      }
      empty={
        <EmptyList
          testID={WORKOUT_TEST_ID.NothingFound}
          text={t(MESSAGE_KEY.LibraryNothingFound)}
        />
      }
      footer={
        isSearching ? (
          <CreateNamed testID={WORKOUT_TEST_ID.Create} query={query} onCreate={create} />
        ) : undefined
      }
      sections={sections}
      keyExtractor={idOf}
      renderItem={({ item, index, section }) => (
        <OfferedRow
          id={item.id}
          synonym={item.synonym}
          isLast={index === section.data.length - 1}
          onPick={pick}
        />
      )}
      renderSectionHeader={({ section: { group, count } }) =>
        isSearching ? (
          <ListSectionTitle>{nameOf(group)}</ListSectionTitle>
        ) : (
          <OfferedGroup
            group={group}
            count={count}
            isOpen={folds.isOpen(group.key)}
            onToggle={folds.toggle}
          />
        )
      }
      renderSectionFooter={() => (isSearching ? <ListSectionEnd /> : null)}
    />
  );
};

/** Nothing until the catalog is read: there is nothing to add yet. */
export const AddExerciseSheet = (props: Props) => {
  const library = useLibrary();
  return library === null ? null : <Offered {...props} library={library} />;
};
