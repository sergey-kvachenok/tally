import type { LocalDb } from '../db/local-db';
import type { AppStore } from './app-store';

/** Runs several dispatches as one gesture: one SQLite transaction, one store notification. */
export type GestureRunner = <T>(fn: () => T) => T;

export const createGestureRunner =
  (db: LocalDb, store: AppStore): GestureRunner =>
  (fn) =>
    store.batch(() => db.transaction(fn));
