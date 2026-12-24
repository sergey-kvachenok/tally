import { exerciseCountMessage, MESSAGE_KEY } from '@tally/shared/i18n';
import { APP_ROUTES, type GroupKey, LIBRARY_TEST_ID } from '@tally/shared/model';
import { router } from 'expo-router';

import { ListRow } from '@/components/ui';
import { useFormatMessage } from '@/lib/i18n/use-format-message';
import { useMessages } from '@/lib/i18n/use-messages';

import { useGroupGestures } from '../hooks/use-group-gestures';
import { useGroupName } from '../hooks/use-group-name';
import type { LibraryList } from '../lib/library';
import { GroupPicture } from './group-picture';
import { ListSectionEnd, ListSectionTitle } from './list-section';
import { ReturnButton } from './return-button';

const open = (key: GroupKey): void => {
  router.push(APP_ROUTES.libraryGroup(key));
};

/** «Группы» of the archive: a tap opens a group to look at it, «Вернуть» brings it back. */
export const ArchivedGroups = ({ lists }: { readonly lists: readonly LibraryList[] }) => {
  const t = useMessages();
  const format = useFormatMessage();
  const nameOf = useGroupName();
  const { bringBack } = useGroupGestures();
  return (
    <>
      <ListSectionTitle>{t(MESSAGE_KEY.ArchiveGroups)}</ListSectionTitle>
      {lists.map(({ group, exercises }, index) => {
        const name = nameOf(group);
        const count = format(exerciseCountMessage(exercises.length));
        return (
          <ListRow
            key={group.key}
            testID={LIBRARY_TEST_ID.archivedGroup(group.key)}
            sign={<GroupPicture group={group} size="row" />}
            title={name}
            note={count}
            isMuted
            isLast={index === lists.length - 1}
            accessibilityLabel={`${name}, ${count}`}
            onPress={() => {
              open(group.key);
            }}
            aside={
              <ReturnButton
                testID={LIBRARY_TEST_ID.returnGroup(group.key)}
                name={name}
                onPress={() => {
                  bringBack(group.key);
                }}
              />
            }
          />
        );
      })}
      <ListSectionEnd />
    </>
  );
};
