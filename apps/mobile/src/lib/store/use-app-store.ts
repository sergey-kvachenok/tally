import { useStore } from 'zustand';

import type { AppState } from './app-state';
import { appStore } from './app-store';
import { selectToast, type ToastRequest, toastStore } from './toast-store';

// The only ways components read the app store (lint forbids importing zustand elsewhere).
// A selector returns a stored value or a primitive; a component never subscribes to the whole
// state.

/** A stored slice, row or primitive; re-renders when it changes by identity. */
export const useAppStore = <T>(selector: (state: AppState) => T): T => useStore(appStore, selector);

/** The toast on screen, or null (the toast channel is a store of its own). */
export const useToast = (): ToastRequest | null => useStore(toastStore, selectToast);
