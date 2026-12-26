import type { LocalDb } from '../db/local-db';
import { ERROR_KIND } from '../errors/constants';
import type { ReportError } from '../errors/error-sink';
import type { AppStore } from './app-store';
import { forgetPastTimes } from './history-reader';
import { TOAST_KIND, type ToastRequest, type ToastStore } from './toast-store';

// One gesture of several dispatches: one SQLite transaction, one store notification, one
// toast. All or nothing: if the gesture throws, or one inside it, SQLite rolls back, and the store and
// the toast are again what they were before it. Toasts the gesture's commands posted merge into one: the last
// message, and an "Undo" that runs every inverse newest first.

export type GestureRunner = <T>(fn: () => T) => T;

type GestureDeps = {
  readonly db: LocalDb;
  readonly store: AppStore;
  readonly toasts: ToastStore;
  readonly report: ReportError;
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
  return { kind: TOAST_KIND.Undo, message: last.message, inverses };
};

export const createGestureRunner = ({ db, store, toasts, report }: GestureDeps): GestureRunner => {
  let depth = 0;
  /** The toasts posted since the outermost gesture began. */
  const shown: ToastRequest[] = [];
  /**
   * One level: when it throws, the store and the toast are again what they were before it, and what it
   * read of the history, which may be of its own rows, is forgotten.
   */
  const level = <T>(fn: () => T): T => {
    const [rows, { current }, posted] = [store.getState(), toasts.getState(), shown.length];
    depth += 1;
    try {
      return db.transaction(fn);
    } catch (error) {
      store.setState(rows, true);
      toasts.setState({ current });
      forgetPastTimes();
      shown.length = posted;
      throw error;
    } finally {
      depth -= 1;
    }
  };
  /** The outermost gesture: the store tells its listeners once, after the transaction. */
  const outermost = <T>(fn: () => T): T => {
    const before = toasts.getState().current;
    shown.length = 0;
    const unsubscribe = toasts.subscribe(({ current }) => {
      if (current !== null && current !== before) shown.push(current);
    });
    /** What the gesture answered, once it is written. */
    const written: T[] = [];
    try {
      store.batch(() => {
        written.push(level(fn));
      });
    } catch (error) {
      // Once it is written, a listener that throws does not make it a failed one.
      if (written.length === 0) throw error;
      report(ERROR_KIND.LocalApply, 'a gesture applied, not shown', error);
    } finally {
      unsubscribe();
    }
    try {
      if (shown.length > 1) toasts.setState({ current: mergeToasts(shown) });
    } catch (error) {
      report(ERROR_KIND.LocalApply, 'a gesture applied, its toast not shown', error);
    }
    return written[0] as T;
  };
  return (fn) => (depth > 0 ? level(fn) : outermost(fn));
};
