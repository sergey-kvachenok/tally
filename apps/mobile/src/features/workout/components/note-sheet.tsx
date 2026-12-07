import { MESSAGE_KEY } from '@tally/shared/i18n';
import { useState } from 'react';

import { BottomSheet, PrimaryButton, TEXT_FIELD, TextField, UiText } from '@/components/ui';
import { useMessages } from '@/lib/i18n/use-messages';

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
  const t = useMessages();
  const [draft, setDraft] = useState(text);
  return (
    <BottomSheet visible onClose={onClose} testID="note-sheet" closeLabel={t(MESSAGE_KEY.Close)}>
      <UiText size="body" weight="semiBold">
        {title}
      </UiText>
      <TextField
        variant={TEXT_FIELD.Note}
        testID="note-input"
        accessibilityLabel={placeholder}
        placeholder={placeholder}
        value={draft}
        onChangeText={setDraft}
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
