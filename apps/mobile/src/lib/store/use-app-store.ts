import { useStore } from 'zustand';
import { useShallow } from 'zustand/react/shallow';

import type { Catalog } from '../db/catalog-view';
import type { AppState } from './app-state';
import { appStore } from './app-store';
import { shownCatalogStore } from './shown-catalog-store';
import { selectToast, selectToastTop, type ToastRequest, toastStore } from './toast-store';

// The only ways components read the app's stores (lint forbids importing zustand elsewhere).
// A selector returns a stored value or a primitive; a component never subscribes to the whole
// state.

/** A stored slice, row or primitive; re-renders when it changes by identity. */
export const useAppStore = <T>(selector: (state: AppState) => T): T => useStore(appStore, selector);

/** Several stored rows; re-renders when one of them changes, comes or goes. */
export const useAppRows = <T>(selector: (state: AppState) => readonly T[]): readonly T[] =>
  useAppStore(useShallow(selector));

/** What the store has now, for a screen that opens with it and does not follow it afterwards. */
export const readAppState = <T>(selector: (state: AppState) => T): T =>
  selector(appStore.getState());

/** The catalog as it is now, for the same; null until it is read. */
export const readShownCatalog = (): Catalog | null => shownCatalogStore.getState().catalog;

/** The toast on screen, or null (the toast channel is a store of its own). */
export const useToast = (): ToastRequest | null => useStore(toastStore, selectToast);

/** Where the toast on screen begins in the window; null without one, and until it has its place. */
export const useToastTop = (): number | null => useStore(toastStore, selectToastTop);

/** Something of the exercise catalog, by a selector as `useAppStore` takes; the catalog is null until it is read. */
export const useShownCatalog = <T>(selector: (catalog: Catalog | null) => T): T =>
  useStore(shownCatalogStore, ({ catalog }) => selector(catalog));
