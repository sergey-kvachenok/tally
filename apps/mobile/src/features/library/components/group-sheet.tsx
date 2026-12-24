import { MESSAGE_KEY } from '@tally/shared/i18n';
import { GROUP_NAME_MAX_LENGTH, isBlank, LIBRARY_TEST_ID } from '@tally/shared/model';
import { useRef, useState } from 'react';
import { View } from 'react-native';

import { PART_TEST_ID, PrimaryButton, Sheet, TextField, UiText } from '@/components/ui';
import { useMessages } from '@/lib/i18n/use-messages';
import { useTheme } from '@/lib/theme/use-theme';

type Props = {
  /** The name an own group has; null: a new group. */
  readonly name: string | null;
  readonly onClose: () => void;
  /** A name that is not empty; false when it could not be stored, and the sheet stays. */
  readonly onSave: (name: string) => boolean;
};

/** «Новая группа» and «Переименовать группу» (requirements 4.8): the name and one button, which Enter is too. Without a name both do nothing. */
export const GroupSheet = ({ name: given, onClose, onSave }: Props) => {
  const t = useMessages();
  const { form } = useTheme().theme.layout.sheet;
  const [name, setName] = useState(given ?? '');
  // The keyboard comes for a field of a window that is on the screen.
  const [isShown, setShown] = useState(false);
  // A second fast tap comes before the sheet is gone.
  const isSaved = useRef(false);
  const save = () => {
    if (isSaved.current || isBlank(name)) return;
    isSaved.current = onSave(name.trim());
  };
  const testID = LIBRARY_TEST_ID.GroupSheet;
  return (
    <Sheet
      testID={testID}
      closeLabel={t(MESSAGE_KEY.Cancel)}
      onClose={onClose}
      onShown={() => {
        setShown(true);
      }}
      hasField
    >
      <View style={{ gap: form.gap, marginTop: form.top }}>
        <UiText
          size="sheetTitle"
          weight="heading"
          heading
          style={{ marginBottom: form.titleGap - form.gap }}
        >
          {t(given === null ? MESSAGE_KEY.GroupNew : MESSAGE_KEY.GroupRename)}
        </UiText>
        <TextField
          testID={LIBRARY_TEST_ID.GroupName}
          look="title"
          label={t(MESSAGE_KEY.GroupName)}
          placeholder={t(MESSAGE_KEY.GroupNamePlaceholder)}
          maxLength={GROUP_NAME_MAX_LENGTH}
          value={name}
          onChangeText={setName}
          autoFocus={isShown}
          onSubmit={save}
        />
        <PrimaryButton
          testID={PART_TEST_ID.action(testID)}
          label={t(given === null ? MESSAGE_KEY.Create : MESSAGE_KEY.Save)}
          isInactive={isBlank(name)}
          onPress={save}
        />
      </View>
    </Sheet>
  );
};
