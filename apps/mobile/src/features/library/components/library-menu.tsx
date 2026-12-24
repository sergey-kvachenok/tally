import { MESSAGE_KEY } from '@tally/shared/i18n';
import { APP_ROUTES, LIBRARY_TEST_ID } from '@tally/shared/model';
import { router } from 'expo-router';

import { ICON, Menu } from '@/components/ui';
import { useMessages } from '@/lib/i18n/use-messages';

import { useLibrary } from '../hooks/use-library';
import { archiveCount } from '../lib/library';

/** «⋯» of the main screen: «Архив» and how much is in it, nothing while it is empty (requirements 4.9). */
export const LibraryMenu = ({ onClose }: { readonly onClose: () => void }) => {
  const t = useMessages();
  const library = useLibrary();
  const count = library === null ? 0 : archiveCount(library);
  return (
    <Menu
      testID={LIBRARY_TEST_ID.Menu}
      closeLabel={t(MESSAGE_KEY.Close)}
      onClose={onClose}
      items={[
        {
          testID: LIBRARY_TEST_ID.OpenArchive,
          icon: ICON.Box,
          label: t(MESSAGE_KEY.Archive),
          value: count === 0 ? undefined : String(count),
          onPress: () => {
            router.push(APP_ROUTES.archive());
          },
        },
      ]}
    />
  );
};
