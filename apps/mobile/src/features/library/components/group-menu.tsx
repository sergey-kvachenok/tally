import type { Group } from '@tally/shared/exercise';
import { groupArchiveMessage, groupName, MESSAGE_KEY } from '@tally/shared/i18n';
import { LIBRARY_TEST_ID } from '@tally/shared/model';
import { useRef } from 'react';

import { ConfirmSheet, ICON, Menu } from '@/components/ui';
import { useFormatMessage } from '@/lib/i18n/use-format-message';
import { useMessages } from '@/lib/i18n/use-messages';

import { useGroupGestures } from '../hooks/use-group-gestures';
import { GroupSheet } from './group-sheet';

/** What is open over a group: its menu, or what one of its lines opened. */
export type OverGroup = 'menu' | 'rename' | 'archive' | null;

type Props = {
  readonly group: Group;
  /** How many exercises it lists. */
  readonly count: number;
  readonly open: OverGroup;
  readonly onOpen: (next: OverGroup) => void;
};

/** «⋯» of a group (requirements 4.4): «Переименовать» of an own one, and «Группу в архив» with its sheet. */
export const GroupMenu = ({ group, count, open, onOpen }: Props) => {
  const t = useMessages();
  const format = useFormatMessage();
  const { rename, archive } = useGroupGestures();
  // One answer to one question: a second fast tap comes before the sheet is gone.
  const isAnswered = useRef(false);
  const close = () => {
    onOpen(null);
  };
  if (open === null) return null;
  if (open === 'rename')
    return (
      <GroupSheet
        name={group.ownName}
        onClose={close}
        onSave={(name) => {
          const isRenamed = rename(group.key, name);
          if (isRenamed) close();
          return isRenamed;
        }}
      />
    );
  if (open === 'archive')
    return (
      <ConfirmSheet
        testID={LIBRARY_TEST_ID.ArchiveSheet}
        title={format({ key: MESSAGE_KEY.GroupArchiveTitle, params: { name: groupName(group) } })}
        lines={[
          { icon: ICON.Box, text: format(groupArchiveMessage(count)) },
          { icon: ICON.Search, text: t(MESSAGE_KEY.GroupArchiveHidden) },
          { icon: ICON.History, text: t(MESSAGE_KEY.GroupArchiveHistory) },
          { icon: ICON.Restore, text: t(MESSAGE_KEY.GroupArchiveReturn) },
        ]}
        cancelLabel={t(MESSAGE_KEY.Cancel)}
        onCancel={close}
        action={{
          label: t(MESSAGE_KEY.ToArchive),
          onPress: () => {
            if (isAnswered.current) return;
            isAnswered.current = true;
            close();
            archive(group, count);
          },
        }}
      />
    );
  const renaming = {
    testID: LIBRARY_TEST_ID.Rename,
    icon: ICON.Pen,
    label: t(MESSAGE_KEY.Rename),
    onPress: () => {
      onOpen('rename');
    },
  };
  const archiving = {
    testID: LIBRARY_TEST_ID.ToArchive,
    icon: ICON.Box,
    label: t(MESSAGE_KEY.GroupArchive),
    onPress: () => {
      isAnswered.current = false;
      onOpen('archive');
    },
  };
  return (
    <Menu
      testID={LIBRARY_TEST_ID.Menu}
      closeLabel={t(MESSAGE_KEY.Close)}
      onClose={close}
      items={group.ownName === null ? [archiving] : [renaming, archiving]}
    />
  );
};
