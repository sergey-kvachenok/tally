import {
  finishDoneMessage,
  finishLeftMessage,
  MESSAGE_KEY,
  type SetsProgress,
} from '@tally/shared/i18n';
import { WORKOUT_TEST_ID } from '@tally/shared/model';
import { useRef } from 'react';

import { ConfirmSheet, ICON } from '@/components/ui';
import { useFormatMessage } from '@/lib/i18n/use-format-message';
import { useMessages } from '@/lib/i18n/use-messages';

type Props = {
  readonly progress: SetsProgress;
  readonly onCancel: () => void;
  /** Called once: a second fast tap comes before the sheet is gone. */
  readonly onFinish: () => void;
};

/** What will happen to the workout (requirements 5.5). */
export const FinishSheet = ({ progress, onCancel, onFinish }: Props) => {
  const t = useMessages();
  const format = useFormatMessage();
  const isAnswered = useRef(false);
  const left = finishLeftMessage(progress);
  return (
    <ConfirmSheet
      testID={WORKOUT_TEST_ID.FinishSheet}
      title={t(MESSAGE_KEY.WorkoutFinishTitle)}
      lines={[
        { icon: ICON.Check, text: format(finishDoneMessage(progress)) },
        ...(left === null ? [] : [{ icon: ICON.Close, text: format(left) }]),
        { icon: ICON.History, text: t(MESSAGE_KEY.WorkoutFinishHistory) },
      ]}
      cancelLabel={t(MESSAGE_KEY.Cancel)}
      onCancel={onCancel}
      action={{
        label: t(MESSAGE_KEY.Finish),
        onPress: () => {
          if (isAnswered.current) return;
          isAnswered.current = true;
          onFinish();
        },
      }}
    />
  );
};
