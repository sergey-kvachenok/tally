import { MESSAGE_KEY } from '@tally/shared/i18n';
import { EXERCISE_TEST_ID } from '@tally/shared/model';
import { useState } from 'react';

import { ConfirmSheet, ICON, OutlinedButton, takeFocusedField } from '@/components/ui';
import { useFormatMessage } from '@/lib/i18n/use-format-message';
import { useMessages } from '@/lib/i18n/use-messages';

type Props = {
  /** The name the exercise is stored under. */
  readonly name: string;
  readonly onDelete: () => void;
};

/** «Удалить упражнение» and the sheet that says what will happen (requirements 4.7). */
export const DeleteButton = ({ name, onDelete }: Props) => {
  const t = useMessages();
  const format = useFormatMessage();
  const [isAsking, setAsking] = useState(false);
  return (
    <>
      <OutlinedButton
        testID={EXERCISE_TEST_ID.Delete}
        label={t(MESSAGE_KEY.ExerciseDelete)}
        icon={ICON.Trash}
        tone="warning"
        onPress={() => {
          if (takeFocusedField()) setAsking(true);
        }}
      />
      {isAsking ? (
        <ConfirmSheet
          testID={EXERCISE_TEST_ID.DeleteSheet}
          title={format({ key: MESSAGE_KEY.ExerciseDeleteTitle, params: { name } })}
          lines={[
            { icon: ICON.Trash, text: t(MESSAGE_KEY.ExerciseDeleteForever) },
            { icon: ICON.History, text: t(MESSAGE_KEY.ExerciseDeleteHistory) },
          ]}
          cancelLabel={t(MESSAGE_KEY.Cancel)}
          onCancel={() => {
            setAsking(false);
          }}
          action={{
            label: t(MESSAGE_KEY.Delete),
            isWarning: true,
            onPress: () => {
              setAsking(false);
              onDelete();
            },
          }}
        />
      ) : null}
    </>
  );
};
