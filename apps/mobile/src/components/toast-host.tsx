import { MESSAGE_KEY } from '@tally/shared/i18n';
import { UNDO_WINDOW_MS } from '@tally/shared/model';
import { useEffect } from 'react';

import { UndoToast } from '@/components/ui';
import { useFormatMessage } from '@/lib/i18n/use-format-message';
import { useMessages } from '@/lib/i18n/use-messages';
import { useRenderProbe } from '@/lib/perf/render-probe';
import { undoToast } from '@/lib/store/dispatcher-registry';
import { dismissToast, TOAST_KIND, toastStore } from '@/lib/store/toast-store';
import { useToast } from '@/lib/store/use-app-store';

/** Shows the current toast for UNDO_WINDOW_MS; "Undo" dispatches the inverse (or restores). */
export const ToastHost = () => {
  useRenderProbe('ToastHost');
  const toast = useToast();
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
      : toast.kind === TOAST_KIND.Restore
        ? () => {
            dismissToast(toastStore, toast.id);
            toast.restore();
          }
        : undefined;
  return (
    <UndoToast
      testID="toast"
      message={format(toast.message)}
      {...(onUndo ? { action: { label: t(MESSAGE_KEY.Undo), onPress: onUndo } } : {})}
    />
  );
};
