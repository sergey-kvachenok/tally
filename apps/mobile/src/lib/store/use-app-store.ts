import { useStore } from 'zustand';

import type { AppState } from './app-state';
import { appStore } from './app-store';

/** Reads the app store with a stable selector (selectors.ts); re-renders on change only. */
export const useAppStore = <T>(selector: (state: AppState) => T): T => useStore(appStore, selector);
