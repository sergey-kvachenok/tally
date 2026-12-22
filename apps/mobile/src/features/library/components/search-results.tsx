import { MESSAGE_KEY } from '@tally/shared/i18n';
import { LIBRARY_TEST_ID } from '@tally/shared/model';
import { useMemo } from 'react';
import { View } from 'react-native';

import { UiText } from '@/components/ui';
import { useMessages } from '@/lib/i18n/use-messages';
import { useTheme } from '@/lib/theme/use-theme';

import type { LibraryExercise } from '../lib/library';
import { search } from '../lib/search';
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
  if (sections.length > 0) return <ExerciseList sections={sections} />;
  return (
    <View
      style={{
        paddingTop: list.top + emptyList.top,
        paddingHorizontal: list.side + emptyList.side,
      }}
    >
      <UiText tone="textSecondary" testID={LIBRARY_TEST_ID.NothingFound}>
        {t(MESSAGE_KEY.LibraryNothingFound)}
      </UiText>
    </View>
  );
};
