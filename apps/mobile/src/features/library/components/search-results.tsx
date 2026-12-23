import { MESSAGE_KEY } from '@tally/shared/i18n';
import { LIBRARY_TEST_ID } from '@tally/shared/model';
import { useMemo } from 'react';
import { ScrollView, View } from 'react-native';

import { UiText } from '@/components/ui';
import { useMessages } from '@/lib/i18n/use-messages';
import { useTheme } from '@/lib/theme/use-theme';

import type { LibraryExercise } from '../lib/library';
import { search } from '../lib/search';
import { CreateNamed } from './create-named';
import { ExerciseList } from './exercise-list';

type Props = { readonly exercises: readonly LibraryExercise[]; readonly query: string };

/** What the typed text finds, by group (requirements 4.3). */
export const SearchResults = ({ exercises, query }: Props) => {
  const t = useMessages();
  const { list, emptyList } = useTheme().theme.layout;
  const sections = useMemo(
    () => search(exercises, query).map(({ group, found }) => ({ group, data: found })),
    [exercises, query],
  );
  const create = <CreateNamed name={query.trim()} />;
  if (sections.length > 0) return <ExerciseList sections={sections} footer={create} />;
  return (
    // The button stays in reach when the keyboard and a large font leave little room.
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ paddingTop: list.top, paddingHorizontal: list.side }}
    >
      <View
        style={{
          paddingTop: emptyList.top,
          paddingHorizontal: emptyList.side,
          paddingBottom: emptyList.bottom,
        }}
      >
        <UiText tone="textSecondary" testID={LIBRARY_TEST_ID.NothingFound}>
          {t(MESSAGE_KEY.LibraryNothingFound)}
        </UiText>
      </View>
      {create}
    </ScrollView>
  );
};
