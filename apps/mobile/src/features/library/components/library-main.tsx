import { MESSAGE_KEY } from '@tally/shared/i18n';
import { APP_ROUTES, LIBRARY_TEST_ID, TAB, tabScreenTestId } from '@tally/shared/model';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Keyboard, KeyboardAvoidingView, StyleSheet } from 'react-native';

import { Screen, SearchField } from '@/components/ui';
import { useMessages } from '@/lib/i18n/use-messages';
import { TAB_TITLE } from '@/lib/navigation/tab-titles';

import { setQuery, useQuery, useTypeFilter } from '../hooks/library-ui-store';
import { useOneAtATime } from '../hooks/use-one-at-a-time';
import { EXERCISE_TYPES } from '../lib/filter';
import { isSearch } from '../lib/search';
import { LibraryBody } from './library-body';
import { LibraryMenu } from './library-menu';
import { TypeRow } from './type-row';

// The name is empty even with a text in the search: «Создать «…»» under it takes the text (requirements 4.6).
const create = (): void => {
  Keyboard.dismiss();
  router.push(APP_ROUTES.newExercise());
};

const nothing = (): void => undefined;

type Props = {
  /** The mode «Порядок» has just ended: «+» and «⋯» came under a finger that may tap a second time. */
  readonly isAfterOrder: boolean;
  readonly onOrder: () => void;
};

/** The main screen outside the mode «Порядок»: the search, the types and the groups (requirements 4.1–4.3). */
export const LibraryMain = ({ isAfterOrder, onOrder }: Props) => {
  const t = useMessages();
  const query = useQuery();
  const filter = useTypeFilter();
  const [isMenuOpen, setMenuOpen] = useState(false);
  const oneAtATime = useOneAtATime();
  useEffect(() => {
    if (isAfterOrder) oneAtATime(nothing);
  }, [isAfterOrder, oneAtATime]);
  return (
    <Screen
      testID={tabScreenTestId(TAB.Library)}
      title={t(TAB_TITLE[TAB.Library])}
      action={{
        label: t(MESSAGE_KEY.LibraryCreate),
        onPress: () => {
          oneAtATime(create);
        },
      }}
      menu={{
        label: t(MESSAGE_KEY.MenuOpen),
        onPress: () => {
          oneAtATime(() => {
            Keyboard.dismiss();
            setMenuOpen(true);
          });
        },
      }}
    >
      <SearchField
        testID={LIBRARY_TEST_ID.Search}
        label={t(MESSAGE_KEY.LibrarySearch)}
        clearLabel={t(MESSAGE_KEY.LibrarySearchClear)}
        value={query}
        onChangeText={setQuery}
      />
      {/* A search goes through every type: the chosen one hides nothing and waits. */}
      {isSearch(query) ? null : <TypeRow types={EXERCISE_TYPES} filter={filter} />}
      <KeyboardAvoidingView behavior="padding" style={styles.body}>
        <LibraryBody query={query} filter={filter} />
      </KeyboardAvoidingView>
      {isMenuOpen ? (
        <LibraryMenu
          onClose={() => {
            setMenuOpen(false);
          }}
          onOrder={onOrder}
        />
      ) : null}
    </Screen>
  );
};

const styles = StyleSheet.create({ body: { flex: 1 } });
