import { createStore, type StoreApi } from 'zustand/vanilla';

import { type AppState, INITIAL_APP_STATE } from './app-state';

export type AppStore = StoreApi<AppState>;

/** A fresh store (tests make their own; the app uses `appStore`). */
export const createAppStore = (initial: AppState = INITIAL_APP_STATE): AppStore =>
  createStore<AppState>()(() => initial);

/** The app's one store. */
export const appStore: AppStore = createAppStore();
