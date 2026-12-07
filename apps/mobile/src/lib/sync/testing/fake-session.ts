import type { EngineSession } from '../engine-session';
import { SESSION_STATE, type SessionState } from '../session';

/** The stored user's session as the engine sees it; `signOut` is supabase-js dropping it. */
export type FakeSession = EngineSession & {
  state: SessionState;
  checks: number;
  readonly signOut: () => void;
};

export const fakeSession = (initial: SessionState = SESSION_STATE.Active): FakeSession => {
  let listener: (() => void) | null = null;
  const session: FakeSession = {
    initial,
    state: initial,
    checks: 0,
    check: () => {
      session.checks += 1;
      return Promise.resolve(session.state);
    },
    watchSignedOut: (onSignedOut) => {
      listener = onSignedOut;
      return () => {
        listener = null;
      };
    },
    signOut: () => {
      session.state = SESSION_STATE.SignedOut;
      listener?.();
    },
  };
  return session;
};
