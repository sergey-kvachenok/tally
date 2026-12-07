import type { InverseCommand } from '@tally/shared/commands';
import type { MessageRef } from '@tally/shared/i18n';
import type { SkipReason } from '@tally/shared/model';
import { createStore, type StoreApi } from 'zustand/vanilla';

// The toast channel: dispatch posts an "Undo" toast, the sender posts a refusal once; the
// toast host shows the current one and dismisses it. UI state only, never persisted.

/** Info: an applied command whose "Undo" could not be offered (too large to send). */
export const TOAST_KIND = { Undo: 'undo', Refusal: 'refusal', Info: 'info' } as const;
export type ToastKind = (typeof TOAST_KIND)[keyof typeof TOAST_KIND];

/** A second line under an undo toast, drawn by its feature (the skip reason chips). */
export const TOAST_ACCESSORY = { SkipReason: 'skip_reason' } as const;
export type ToastAccessory = {
  readonly kind: typeof TOAST_ACCESSORY.SkipReason;
  readonly workoutExerciseId: string;
  readonly reason: SkipReason | null;
};

export type ToastRequest =
  | {
      readonly id: string;
      readonly kind: typeof TOAST_KIND.Undo;
      readonly message: MessageRef;
      /** Dispatched in order by "Undo": one inverse, or a gesture's commands newest first. */
      readonly inverses: readonly InverseCommand[];
      readonly accessory?: ToastAccessory;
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

/** Puts (or replaces) the accessory of the undo toast with this id; any other toast stays. */
export const setToastAccessory = (
  store: ToastStore,
  id: string,
  accessory: ToastAccessory,
): void => {
  const current = store.getState().current;
  if (current?.id === id && current.kind === TOAST_KIND.Undo) {
    store.setState({ current: { ...current, accessory } });
  }
};
