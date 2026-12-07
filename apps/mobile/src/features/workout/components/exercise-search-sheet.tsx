import { MESSAGE_KEY } from '@tally/shared/i18n';
import { useCallback, useMemo, useState } from 'react';
import { FlatList, TextInput } from 'react-native';

import { BottomSheet, TapArea, UiText } from '@/components/ui';
import { useFormatMessage } from '@/lib/i18n/use-format-message';
import { detectLocale, useMessages } from '@/lib/i18n/use-messages';
import { readExerciseOptions } from '@/lib/library/exercise-option';
import { useTheme } from '@/lib/theme/use-theme';

import type { ExerciseChoice } from '../actions/exercise-choice';
import { type PreparedOption, prepareOptions, searchExercises } from '../lib/search-exercises';

type Props = {
  readonly visible: boolean;
  readonly onClose: () => void;
  readonly onChoose: (choice: ExerciseChoice) => void;
  /** Opens with this text already typed (screen previews). */
  readonly initialQuery?: string;
};

const keyOf = (item: PreparedOption) => item.option.key;

/** "+ exercise" and "Replace": search the library and the catalog, or create a new one. */
export const ExerciseSearchSheet = ({ visible, onClose, onChoose, initialQuery = '' }: Props) => {
  const { theme } = useTheme();
  const t = useMessages();
  const format = useFormatMessage();
  const locale = detectLocale();
  const [query, setQuery] = useState(initialQuery);
  const prepared = useMemo(
    () => (visible ? prepareOptions(readExerciseOptions(), locale) : []),
    [visible, locale],
  );
  const result = useMemo(() => searchExercises(prepared, query, locale), [prepared, query, locale]);
  const row = useMemo(
    () => ({
      minHeight: theme.touch.actionDp,
      borderBottomWidth: theme.layout.hairline,
      borderBottomColor: theme.colors.line,
    }),
    [theme],
  );
  const name = query.trim();
  const createLabel = format({ key: MESSAGE_KEY.SearchCreate, params: { name } });
  const renderItem = useCallback(
    ({ item }: { readonly item: PreparedOption }) => (
      <TapArea
        testID={`search-option-${item.option.key}`}
        accessibilityLabel={item.label}
        onPress={() => {
          onChoose({ kind: 'option', option: item.option });
        }}
        style={row}
      >
        <UiText size="body" weight="medium">
          {item.label}
        </UiText>
      </TapArea>
    ),
    [onChoose, row],
  );
  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      testID="search-sheet"
      closeLabel={t(MESSAGE_KEY.Close)}
    >
      <TextInput
        testID="search-input"
        accessibilityLabel={t(MESSAGE_KEY.SearchPlaceholder)}
        placeholder={t(MESSAGE_KEY.SearchPlaceholder)}
        placeholderTextColor={theme.colors.textSecondary}
        value={query}
        onChangeText={setQuery}
        autoFocus
        style={{
          minHeight: theme.touch.minDp,
          borderRadius: theme.radii.button,
          backgroundColor: theme.colors.surface,
          paddingHorizontal: theme.spacing.md,
          color: theme.colors.text,
          fontFamily: theme.fonts.medium,
          fontSize: theme.type.body,
        }}
      />
      <FlatList
        style={{ marginTop: theme.spacing.sm }}
        keyboardShouldPersistTaps="handled"
        data={result.options}
        keyExtractor={keyOf}
        renderItem={renderItem}
        ListHeaderComponent={
          result.canCreate ? (
            <TapArea
              testID="search-create"
              accessibilityLabel={createLabel}
              onPress={() => {
                onChoose({ kind: 'create', name });
              }}
              style={row}
            >
              <UiText size="body" weight="semiBold" tone="accent">
                {createLabel}
              </UiText>
            </TapArea>
          ) : undefined
        }
        ListEmptyComponent={
          result.canCreate ? undefined : (
            <UiText size="label" tone="textSecondary">
              {t(MESSAGE_KEY.SearchNothing)}
            </UiText>
          )
        }
      />
    </BottomSheet>
  );
};
