import type { AppStore } from '../store/app-store';
import { patchSync } from '../store/store-writes';
import { type FlushResult, SENDER_FAILURE } from './outbox-sender';
import { type ReportSyncError, SYNC_ERROR_KIND } from './report-sync-error';
import { SESSION_STATE, type SessionState } from './session';

// The engine's view of the session (session.ts): sync runs only while the stored user's
// session is active. Signed out, the scheduler stops, the store's `signedOut` shows the
// banner and the loss is reported once; nothing signs in anew. A session that could not be
// checked (no network) is checked again before the next send.

/** What the engine is given about the session; the app wires supabase.auth, tests fakes. */
export type EngineSession = {
  readonly initial: SessionState;
  /** The same persisted session checked again (refreshed when it can be). */
  readonly check: () => Promise<SessionState>;
  /** Called when supabase-js drops the session; returns the unsubscribe. */
  readonly watchSignedOut: (onSignedOut: () => void) => () => void;
};

export type SessionGate = {
  readonly isActive: () => boolean;
  readonly isSignedOut: () => boolean;
  /** True when sync may run now; a session not known active is checked first. */
  readonly ensure: () => Promise<boolean>;
  /** "Sign in again": the session is checked again whatever its state. */
  readonly restore: () => Promise<boolean>;
  /** The flush, run only when ensure() says sync may run. */
  readonly guard: (flush: () => Promise<FlushResult>) => () => Promise<FlushResult>;
  readonly stop: () => void;
};

const NO_SESSION: FlushResult = {
  ok: false,
  failure: SENDER_FAILURE.NoSession,
  detail: 'no session for the stored user',
};

export const createSessionGate = (
  session: EngineSession,
  store: AppStore,
  report: ReportSyncError,
  /** Called when the session becomes active or stops being active (Realtime follows it). */
  onActiveChange: (active: boolean) => void,
): SessionGate => {
  let state: SessionState | null = null;
  // After stop() a check still in flight changes nothing (no Realtime after the engine).
  let stopped = false;
  const enter = (next: SessionState): void => {
    if (stopped) return;
    const lost = next === SESSION_STATE.SignedOut && state !== SESSION_STATE.SignedOut;
    const wasActive = state === SESSION_STATE.Active;
    const known = state !== null;
    state = next;
    patchSync(store, { signedOut: state === SESSION_STATE.SignedOut });
    if (lost) report(SYNC_ERROR_KIND.SignedOut, 'the stored user has no session; sync stopped');
    if (known && wasActive !== (state === SESSION_STATE.Active)) onActiveChange(!wasActive);
  };
  enter(session.initial);
  const restore = async (): Promise<boolean> => {
    enter(await session.check());
    return state === SESSION_STATE.Active;
  };
  const unsubscribe = session.watchSignedOut(() => {
    enter(SESSION_STATE.SignedOut);
  });
  const ensure = (): Promise<boolean> =>
    state === SESSION_STATE.Active ? Promise.resolve(true) : restore();
  return {
    isActive: () => state === SESSION_STATE.Active,
    isSignedOut: () => state === SESSION_STATE.SignedOut,
    ensure,
    restore,
    guard: (flush) => async () => ((await ensure()) ? flush() : NO_SESSION),
    stop: () => {
      stopped = true;
      unsubscribe();
    },
  };
};
