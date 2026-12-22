import { MESSAGE_KEY } from '@tally/shared/i18n';
import { useEffect } from 'react';

import { UndoToast } from '@/components/ui';
import { useFormatMessage } from '@/lib/i18n/use-format-message';
import { useMessages } from '@/lib/i18n/use-messages';
import { useRenderProbe } from '@/lib/perf/render-probe';
import { undoToast } from '@/lib/store/dispatcher-registry';
import { dismissToast, TOAST_KIND, toastLifetimeMs, toastStore } from '@/lib/store/toast-store';
import { useToast } from '@/lib/store/use-app-store';

/** Shows the current toast for its lifetime; "Undo" dispatches the inverse, or puts a discarded change back. */
export const ToastHost = () => {
  useRenderProbe('ToastHost');
  const toast = useToast();
  const t = useMessages();
  const format = useFormatMessage();
  useEffect(() => {
    if (toast === null) return undefined;
    const timer = setTimeout(() => {
      dismissToast(toastStore, toast.id);
    }, toastLifetimeMs(toast));
    return () => {
      clearTimeout(timer);
    };
  }, [toast]);
  if (toast === null) return null;
  const onUndo =
    toast.kind === TOAST_KIND.Refusal
      ? undefined
      : () => {
          dismissToast(toastStore, toast.id);
          if (toast.kind === TOAST_KIND.Undo) undoToast(toast);
          else toast.undo();
        };
  return (
    <UndoToast
      testID="toast"
      message={format(toast.message)}
      {...(onUndo ? { action: { label: t(MESSAGE_KEY.Undo), onPress: onUndo } } : {})}
    />
  );
};
