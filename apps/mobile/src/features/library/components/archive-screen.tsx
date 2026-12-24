import { MESSAGE_KEY } from '@tally/shared/i18n';
import { APP_ROUTES, LIBRARY_TEST_ID, TAB } from '@tally/shared/model';

import { Screen } from '@/components/ui';
import { useMessages } from '@/lib/i18n/use-messages';
import { useBackTo } from '@/lib/navigation/use-back-to';

import { useLibrary } from '../hooks/use-library';
import { ArchiveList } from './archive-list';

/** «Архив» (requirements 4.9). */
export const ArchiveScreen = () => {
  const t = useMessages();
  const library = useLibrary();
  const goBack = useBackTo(APP_ROUTES.tab(TAB.Library));
  return (
    <Screen
      testID={LIBRARY_TEST_ID.ArchiveScreen}
      title={t(MESSAGE_KEY.Archive)}
      back={{ label: t(MESSAGE_KEY.Back), onPress: goBack }}
    >
      {library === null ? null : <ArchiveList library={library} />}
    </Screen>
  );
};
