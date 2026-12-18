import type { LocalDb } from '../db/local-db';
import { createSqliteReadModel } from '../db/sqlite-read-model';
import type { AppStore } from './app-store';
import { projectInto, refreshPending } from './store-writes';
import { TOAST_KIND, type ToastRequest, type ToastStore } from './toast-store';

// One gesture of several dispatches: one SQLite transaction, one store notification, one
// toast. All or nothing: if the gesture throws, SQLite rolls back, the store is projected
// again from the rolled-back database and the toast shown before it comes back. Toasts the
// gesture's commands posted merge into one: the last message, and an "Undo" that runs every
// inverse newest first.

export type GestureRunner = <T>(fn: () => T) => T;

type GestureDeps = {
  readonly db: LocalDb;
  readonly store: AppStore;
  readonly toasts: ToastStore;
  readonly userId: string;
};

/** One toast for several: a refusal wins, else one "Undo" of every inverse, newest first. */
export const mergeToasts = (shown: readonly ToastRequest[]): ToastRequest | null => {
  const last = shown.at(-1);
  if (last === undefined || shown.length === 1) return last ?? null;
  // The newest refusal; a reverse scan, since the device's Hermes is not known to have findLast.
  const refusal = [...shown].reverse().find((t) => t.kind === TOAST_KIND.Refusal);
  if (refusal !== undefined) return refusal;
  const undos = shown.flatMap((t) => (t.kind === TOAST_KIND.Undo ? [t] : []));
  const inverses = [...undos].reverse().flatMap((t) => t.inverses);
  return { id: last.id, kind: TOAST_KIND.Undo, message: last.message, inverses };
};

export const createGestureRunner = (deps: GestureDeps): GestureRunner => {
  let depth = 0;
  const restore = () => {
    projectInto(deps.store, createSqliteReadModel(deps.db, deps.userId));
    refreshPending(deps.store, deps.db);
  };
  return (fn) => {
    // A nested gesture is part of the outer one: the outer one merges and restores.
    if (depth > 0) return deps.db.transaction(fn);
    const before = deps.toasts.getState().current;
    const shown: ToastRequest[] = [];
    const unsubscribe = deps.toasts.subscribe(({ current }) => {
      if (current !== null && current !== before) shown.push(current);
    });
    depth += 1;
    try {
      return deps.store.batch(() => {
        try {
          return deps.db.transaction(fn);
        } catch (error) {
          restore();
          shown.length = 0;
          deps.toasts.setState({ current: before });
          throw error;
        }
      });
    } finally {
      depth -= 1;
      unsubscribe();
      if (shown.length > 1) deps.toasts.setState({ current: mergeToasts(shown) });
    }
  };
};
