import type { MessageRef } from '@tally/shared/i18n';

import { showToast, TOAST_KIND, toastStore } from './toast-store';

/** Says that a choice, a typed text or a gesture was not taken; nothing changed. */
export const showRefused = (message: MessageRef): void => {
  showToast(toastStore, { kind: TOAST_KIND.Refusal, message });
};

/** Says what a gesture without «Отменить» did. */
export const showDone = (message: MessageRef): void => {
  showToast(toastStore, { kind: TOAST_KIND.Done, message });
};
