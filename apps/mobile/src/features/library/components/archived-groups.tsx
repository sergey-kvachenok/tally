import { MESSAGE_KEY } from '@tally/shared/i18n';

import { useMessages } from '@/lib/i18n/use-messages';

import type { LibraryList } from '../lib/library';
import { ArchivedGroupRow } from './archived-group-row';
import { ListSectionEnd, ListSectionTitle } from './list-section';

/** «Группы» of the archive. */
export const ArchivedGroups = ({ lists }: { readonly lists: readonly LibraryList[] }) => {
  const t = useMessages();
  return (
    <>
      <ListSectionTitle>{t(MESSAGE_KEY.ArchiveGroups)}</ListSectionTitle>
      {lists.map(({ group, exercises }, index) => (
        <ArchivedGroupRow
          key={group.key}
          group={group}
          count={exercises.length}
          isLast={index === lists.length - 1}
        />
      ))}
      <ListSectionEnd />
    </>
  );
};
