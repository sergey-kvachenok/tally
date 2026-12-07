import { MESSAGE_KEY } from '@tally/shared/i18n';
import { UNDO_WINDOW_MS } from '@tally/shared/model';
import { useEffect } from 'react';
import { useStore } from 'zustand';

import { UndoToast } from '@/components/ui';
import { SkipReasonAccessory } from '@/features/workout';
import { useFormatMessage } from '@/lib/i18n/use-format-message';
import { useMessages } from '@/lib/i18n/use-messages';
import { undoToast } from '@/lib/store/dispatcher-registry';
import {
  dismissToast,
  selectToast,
  TOAST_ACCESSORY,
  TOAST_KIND,
  toastStore,
} from '@/lib/store/toast-store';

/** Shows the current toast for UNDO_WINDOW_MS; "Undo" dispatches the inverse. */
export const ToastHost = () => {
  const toast = useStore(toastStore, selectToast);
  const t = useMessages();
  const format = useFormatMessage();
  useEffect(() => {
    if (toast === null) return undefined;
    const timer = setTimeout(() => {
      dismissToast(toastStore, toast.id);
    }, UNDO_WINDOW_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [toast]);
  if (toast === null) return null;
  const onUndo =
    toast.kind === TOAST_KIND.Undo
      ? () => {
          dismissToast(toastStore, toast.id);
          undoToast(toast);
        }
      : undefined;
  const accessory = toast.kind === TOAST_KIND.Undo ? toast.accessory : undefined;
  return (
    <UndoToast
      testID="toast"
      message={format(toast.message)}
      {...(onUndo ? { action: { label: t(MESSAGE_KEY.Undo), onPress: onUndo } } : {})}
    >
      {accessory?.kind === TOAST_ACCESSORY.SkipReason ? (
        <SkipReasonAccessory
          toastId={toast.id}
          workoutExerciseId={accessory.workoutExerciseId}
          reason={accessory.reason}
        />
      ) : null}
    </UndoToast>
  );
};
