import type { InverseCommand } from '@tally/shared/commands';
import type { MessageRef } from '@tally/shared/i18n';
import { createStore, type StoreApi } from 'zustand/vanilla';

// The toast channel: dispatch posts an "Undo" toast, a refused gesture or undo posts a
// refusal, a discard of the not-saved commands posts its own "Undo"; the toast host shows the
// current one and dismisses it. UI state only, never persisted.

/**
 * Info: an applied command whose "Undo" could not be offered (too large to send), or a sync
 * action that failed. Restore: the "Undo" of a sync gesture that is not a command (a discard
 * of the refused commands): it puts back exactly what the gesture took.
 */
export const TOAST_KIND = {
  Undo: 'undo',
  Refusal: 'refusal',
  Info: 'info',
  Restore: 'restore',
} as const;
export type ToastKind = (typeof TOAST_KIND)[keyof typeof TOAST_KIND];

export type ToastRequest =
  | {
      readonly id: string;
      readonly kind: typeof TOAST_KIND.Undo;
      readonly message: MessageRef;
      /** Dispatched in order by "Undo": one inverse, or a gesture's commands newest first. */
      readonly inverses: readonly InverseCommand[];
    }
  | {
      readonly id: string;
      readonly kind: typeof TOAST_KIND.Restore;
      readonly message: MessageRef;
      /** Run by "Undo"; says itself when it could not restore. */
      readonly restore: () => void;
    }
  | {
      readonly id: string;
      readonly kind: typeof TOAST_KIND.Refusal | typeof TOAST_KIND.Info;
      readonly message: MessageRef;
    };

export type ToastState = { readonly current: ToastRequest | null };
export type ToastStore = StoreApi<ToastState>;

export const createToastStore = (): ToastStore =>
  createStore<ToastState>()(() => ({ current: null }));

export const toastStore: ToastStore = createToastStore();

export const selectToast = (state: ToastState): ToastRequest | null => state.current;

/** Shows a toast; a newer toast replaces the one on screen. */
export const showToast = (store: ToastStore, toast: ToastRequest): void => {
  store.setState({ current: toast });
};

/** Dismisses the toast with this id; a newer toast stays. */
export const dismissToast = (store: ToastStore, id: string): void => {
  if (store.getState().current?.id === id) store.setState({ current: null });
};
