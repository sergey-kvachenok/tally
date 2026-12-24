import { MESSAGE_KEY } from '@tally/shared/i18n';
import { LIBRARY_TEST_ID } from '@tally/shared/model';
import { useMemo } from 'react';
import { ScrollView } from 'react-native';

import { useMessages } from '@/lib/i18n/use-messages';
import { useTheme } from '@/lib/theme/use-theme';

import type { Library } from '../lib/library';
import { search } from '../lib/search';
import { CreateNamed } from './create-named';
import { EmptyList } from './empty-list';
import { ExerciseList } from './exercise-list';

type Props = { readonly library: Library; readonly query: string };

/** What the typed text finds, by group (requirements 4.3). */
export const SearchResults = ({ library, query }: Props) => {
  const t = useMessages();
  const { list } = useTheme().theme.layout;
  const sections = useMemo(
    () => search(library, query).map(({ group, found }) => ({ group, data: found })),
    [library, query],
  );
  const create = <CreateNamed name={query.trim()} />;
  if (sections.length > 0) return <ExerciseList sections={sections} footer={create} />;
  return (
    // The button stays in reach when the keyboard and a large font leave little room.
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ paddingTop: list.top, paddingHorizontal: list.side }}
    >
      <EmptyList testID={LIBRARY_TEST_ID.NothingFound} text={t(MESSAGE_KEY.LibraryNothingFound)} />
      {create}
    </ScrollView>
  );
};
