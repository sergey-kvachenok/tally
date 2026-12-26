import { MESSAGE_KEY } from '@tally/shared/i18n';
import { useEffect } from 'react';

import { TOAST_TEST_ID, UndoToast } from '@/components/ui';
import { useFormatMessage } from '@/lib/i18n/use-format-message';
import { useMessages } from '@/lib/i18n/use-messages';
import { useRenderProbe } from '@/lib/perf/render-probe';
import { undoToast } from '@/lib/store/dispatcher-registry';
import {
  dismissToast,
  hasUndo,
  placeToast,
  toastLifetimeMs,
  toastStore,
} from '@/lib/store/toast-store';
import { useToast } from '@/lib/store/use-app-store';

const onPlaced = (top: number) => {
  placeToast(toastStore, top);
};

/** Shows the current toast for its lifetime; "Undo" dispatches the inverse. */
export const ToastHost = () => {
  useRenderProbe('ToastHost');
  const toast = useToast();
  const t = useMessages();
  const format = useFormatMessage();
  useEffect(() => {
    if (toast === null) return undefined;
    const timer = setTimeout(() => {
      dismissToast(toastStore, toast);
    }, toastLifetimeMs(toast));
    return () => {
      clearTimeout(timer);
    };
  }, [toast]);
  if (toast === null) return null;
  const onUndo = hasUndo(toast)
    ? () => {
        // One that failed left what it says in its place, or the toast itself to try again.
        if (!undoToast(toast)) return;
        dismissToast(toastStore, toast);
        toast.onUndone?.();
      }
    : undefined;
  return (
    <UndoToast
      testID={TOAST_TEST_ID}
      message={format(toast.message)}
      onPlaced={onPlaced}
      {...(onUndo ? { action: { label: t(MESSAGE_KEY.Undo), onPress: onUndo } } : {})}
    />
  );
};
