import { MESSAGE_KEY, nameIn } from '@tally/shared/i18n';
import { useMemo, useState } from 'react';
import { ScrollView, TextInput } from 'react-native';

import { BottomSheet, TapArea, UiText } from '@/components/ui';
import { useFormatMessage } from '@/lib/i18n/use-format-message';
import { detectLocale, useMessages } from '@/lib/i18n/use-messages';
import { readExerciseOptions } from '@/lib/library/exercise-option';
import { useTheme } from '@/lib/theme/use-theme';

import type { ExerciseChoice } from '../actions/exercise-choice';
import { searchExercises } from '../lib/search-exercises';

type Props = {
  readonly visible: boolean;
  readonly onClose: () => void;
  readonly onChoose: (choice: ExerciseChoice) => void;
  /** Opens with this text already typed (screen previews). */
  readonly initialQuery?: string;
};

/** "+ exercise" and "Replace": search the library and the catalog, or create a new one. */
export const ExerciseSearchSheet = ({ visible, onClose, onChoose, initialQuery = '' }: Props) => {
  const { theme } = useTheme();
  const t = useMessages();
  const format = useFormatMessage();
  const locale = detectLocale();
  const [query, setQuery] = useState(initialQuery);
  const options = useMemo(() => (visible ? readExerciseOptions() : []), [visible]);
  const result = useMemo(() => searchExercises(options, query, locale), [options, query, locale]);
  const choose = (choice: ExerciseChoice) => {
    setQuery('');
    onChoose(choice);
  };
  const row = {
    minHeight: theme.touch.actionDp,
    borderBottomWidth: theme.layout.hairline,
    borderBottomColor: theme.colors.line,
  };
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
      <ScrollView keyboardShouldPersistTaps="handled" style={{ marginTop: theme.spacing.sm }}>
        {result.canCreate ? (
          <TapArea
            testID="search-create"
            accessibilityLabel={format({
              key: MESSAGE_KEY.SearchCreate,
              params: { name: query.trim() },
            })}
            onPress={() => {
              choose({ kind: 'create', name: query.trim() });
            }}
            style={row}
          >
            <UiText size="body" weight="semiBold" tone="accent">
              {format({ key: MESSAGE_KEY.SearchCreate, params: { name: query.trim() } })}
            </UiText>
          </TapArea>
        ) : null}
        {result.options.map((option) => (
          <TapArea
            key={option.key}
            testID={`search-option-${option.key}`}
            accessibilityLabel={nameIn(locale, option.name)}
            onPress={() => {
              choose({ kind: 'option', option });
            }}
            style={row}
          >
            <UiText size="body" weight="medium">
              {nameIn(locale, option.name)}
            </UiText>
          </TapArea>
        ))}
        {result.options.length === 0 && !result.canCreate ? (
          <UiText size="label" tone="textSecondary">
            {t(MESSAGE_KEY.SearchNothing)}
          </UiText>
        ) : null}
      </ScrollView>
    </BottomSheet>
  );
};
