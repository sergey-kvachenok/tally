import { MESSAGE_KEY } from '@tally/shared/i18n';
import { LIBRARY_TEST_ID } from '@tally/shared/model';
import { useMemo } from 'react';
import { View } from 'react-native';

import { useMessages } from '@/lib/i18n/use-messages';
import { useTheme } from '@/lib/theme/use-theme';

import { OneAtATimeContext, useOneAtATime } from '../hooks/use-one-at-a-time';
import type { Library } from '../lib/library';
import { ArchivedGroups } from './archived-groups';
import { EmptyList } from './empty-list';
import { ExerciseList } from './exercise-list';

/** What went to the archive: the groups, then the exercises that went by themselves, by group. */
export const ArchiveList = ({ library }: { readonly library: Library }) => {
  const t = useMessages();
  const { list } = useTheme().theme.layout;
  const oneAtATime = useOneAtATime();
  const { lists } = library;
  const groups = lists.filter(({ group }) => group.isArchived);
  const sections = useMemo(
    () =>
      lists
        .filter(({ archived }) => archived.length > 0)
        .map(({ group, archived }) => ({
          group,
          data: archived.map(({ id }) => ({ id, synonym: null })),
        })),
    [lists],
  );
  if (groups.length === 0 && sections.length === 0)
    return (
      <View style={{ paddingTop: list.top, paddingHorizontal: list.side }}>
        <EmptyList testID={LIBRARY_TEST_ID.ArchiveEmpty} text={t(MESSAGE_KEY.ArchiveEmpty)} />
      </View>
    );
  return (
    <OneAtATimeContext value={oneAtATime}>
      <ExerciseList
        rows="archived"
        sections={sections}
        header={groups.length === 0 ? undefined : <ArchivedGroups lists={groups} />}
      />
    </OneAtATimeContext>
  );
};
