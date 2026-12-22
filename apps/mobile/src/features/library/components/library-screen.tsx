import { MESSAGE_KEY } from '@tally/shared/i18n';
import { LIBRARY_TEST_ID, TAB, tabScreenTestId } from '@tally/shared/model';
import { useState } from 'react';
import { KeyboardAvoidingView, StyleSheet } from 'react-native';

import { Screen, SearchField } from '@/components/ui';
import { useMessages } from '@/lib/i18n/use-messages';
import { TAB_TITLE } from '@/lib/navigation/tab-titles';

import { useTypeFilter } from '../hooks/library-ui-store';
import { EXERCISE_TYPES } from '../lib/filter';
import { isSearch } from '../lib/search';
import { LibraryBody } from './library-body';
import { TypeRow } from './type-row';

/** The «Библиотека» tab (requirements 4.1–4.3): the search, the types and the muscle groups. */
export const LibraryScreen = () => {
  const t = useMessages();
  const [query, setQuery] = useState('');
  const filter = useTypeFilter();
  return (
    <Screen testID={tabScreenTestId(TAB.Library)} title={t(TAB_TITLE[TAB.Library])}>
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
    </Screen>
  );
};

const styles = StyleSheet.create({ body: { flex: 1 } });
