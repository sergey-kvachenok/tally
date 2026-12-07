import { MESSAGE_KEY } from '@tally/shared/i18n';
import { useState } from 'react';
import { TextInput } from 'react-native';

import { BottomSheet, PrimaryButton, UiText } from '@/components/ui';
import { useMessages } from '@/lib/i18n/use-messages';
import { useTheme } from '@/lib/theme/use-theme';

type Props = {
  readonly title: string;
  readonly text: string;
  readonly placeholder: string;
  readonly onClose: () => void;
  /** The text as typed; the caller turns it into AddNote / EditNote / DeleteNote. */
  readonly onSave: (text: string) => void;
};

/** The note of a card or of the workout: free text; emptied = deleted (with "Undo"). */
export const NoteSheet = ({ title, text, placeholder, onClose, onSave }: Props) => {
  const { theme } = useTheme();
  const t = useMessages();
  const [draft, setDraft] = useState(text);
  return (
    <BottomSheet visible onClose={onClose} testID="note-sheet" closeLabel={t(MESSAGE_KEY.Close)}>
      <UiText size="body" weight="semiBold">
        {title}
      </UiText>
      <TextInput
        testID="note-input"
        accessibilityLabel={placeholder}
        placeholder={placeholder}
        placeholderTextColor={theme.colors.textSecondary}
        value={draft}
        onChangeText={setDraft}
        multiline
        autoFocus
        style={{
          minHeight: theme.touch.actionDp * 2,
          marginVertical: theme.spacing.sm,
          borderRadius: theme.radii.button,
          backgroundColor: theme.colors.surface,
          padding: theme.spacing.md,
          color: theme.colors.text,
          fontFamily: theme.fonts.regular,
          fontSize: theme.type.body,
          textAlignVertical: 'top',
        }}
      />
      <PrimaryButton
        label={t(MESSAGE_KEY.SetSave)}
        testID="note-save"
        onPress={() => {
          onSave(draft);
          onClose();
        }}
      />
    </BottomSheet>
  );
};
