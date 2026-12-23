import type { InverseCommand } from '@tally/shared/commands';
import type { MessageRef } from '@tally/shared/i18n';
import { UNDO_WINDOW_MS } from '@tally/shared/model';
import { createStore, type StoreApi } from 'zustand/vanilla';

// The toast channel: dispatch posts an "Undo" toast; a gesture, an undo, a typed text or a
// choice that was refused posts a refusal; a gesture without an "Undo" says what it did; a discarded
// refusal posts its own "Undo", which is no command (decisions/offline.md, "System writers never
// dispatch"). The toast host shows the current one and dismisses it. UI state only, never persisted.

export const TOAST_KIND = {
  Undo: 'undo',
  Refusal: 'refusal',
  Done: 'done',
  Discarded: 'discarded',
} as const;

export type ToastRequest =
  | {
      readonly id: string;
      readonly kind: typeof TOAST_KIND.Undo;
      readonly message: MessageRef;
      /** Dispatched in order by "Undo": one inverse, or a gesture's commands newest first. */
      readonly inverses: readonly InverseCommand[];
      /** What the screen does once all of them are applied. */
      readonly onUndone?: (() => void) | undefined;
    }
  | {
      readonly id: string;
      readonly kind: typeof TOAST_KIND.Discarded;
      readonly message: MessageRef;
      /** Puts back what was discarded; it says a failure by itself. */
      readonly undo: () => void;
    }
  | {
      readonly id: string;
      readonly kind: typeof TOAST_KIND.Refusal | typeof TOAST_KIND.Done;
      readonly message: MessageRef;
    };

type ToastState = {
  readonly current: ToastRequest | null;
  /** Where the shown one begins in the window; null until it has its place. */
  readonly top: number | null;
};
export type ToastStore = StoreApi<ToastState>;

export const createToastStore = (): ToastStore =>
  createStore<ToastState>()(() => ({ current: null, top: null }));

export const toastStore: ToastStore = createToastStore();

export const selectToast = (state: ToastState): ToastRequest | null => state.current;
export const selectToastTop = (state: ToastState): number | null => state.top;

type UndoableToast = Exclude<ToastRequest, { kind: 'refusal' | 'done' }>;

export const hasUndo = (toast: ToastRequest): toast is UndoableToast =>
  toast.kind === TOAST_KIND.Undo || toast.kind === TOAST_KIND.Discarded;

/** How long a message without "Undo" stays, as in the prototype. */
const MESSAGE_MS = 2_400;

/** How long a toast stays: one with "Undo" for UNDO_WINDOW_MS. */
export const toastLifetimeMs = (toast: ToastRequest): number =>
  hasUndo(toast) ? UNDO_WINDOW_MS : MESSAGE_MS;

/** Shows a toast; a newer toast replaces the one on screen, in its place until it has its own. */
export const showToast = (store: ToastStore, toast: ToastRequest): void => {
  store.setState({ current: toast });
};

type Undoable = {
  readonly commandId: string;
  readonly inverse: InverseCommand | undefined;
  /** What the command says it did; null: nothing is shown. */
  readonly message: MessageRef | null;
  readonly onUndone?: (() => void) | undefined;
};

/** The "Undo" toast of one applied command, when it has an inverse and something to say. */
export const showUndo = (
  store: ToastStore,
  { commandId, inverse, message, onUndone }: Undoable,
): void => {
  if (inverse === undefined || message === null) return;
  showToast(store, {
    id: commandId,
    kind: TOAST_KIND.Undo,
    message,
    inverses: [inverse],
    onUndone,
  });
};

/** The toast on screen has its place. */
export const placeToast = (store: ToastStore, top: number): void => {
  if (store.getState().current !== null) store.setState({ top });
};

/** Dismisses the toast with this id; a newer toast stays. */
export const dismissToast = (store: ToastStore, id: string): void => {
  if (store.getState().current?.id === id) store.setState({ current: null, top: null });
};
