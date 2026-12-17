import { COMMAND_KIND, COMMAND_SOURCE, REFUSAL_REASON } from '@tally/shared/commands';
import { COMMAND_RESULT } from '@tally/shared/model';
import { describe, expect, it } from 'vitest';

import { countOutbox } from '../db/outbox';
import { SYNC_ERROR_KIND } from './report-sync-error';
import { SESSION_STATE } from './session';
import { fakeSession } from './testing/fake-session';
import { createEngineHarness } from './testing/engine-harness';

// Signed out (the stored user has no session), the engine sends nothing, pulls nothing and
// discards nothing; the store says so and the loss is reported once. "Sign in again" only
// checks the same session; when it is back, the queue goes out.

const toggleSound = {
  kind: COMMAND_KIND.UpdateSettings,
  source: COMMAND_SOURCE.Ui,
  payload: { soundEnabled: false },
};

const lostReports = (harness: ReturnType<typeof createEngineHarness>) =>
  harness.reported.filter((r) => r.kind === SYNC_ERROR_KIND.SignedOut);

describe('a stored user without a session', () => {
  it('sends and pulls nothing, shows the signed-out state, reports it once', async () => {
    const harness = createEngineHarness({ session: fakeSession(SESSION_STATE.SignedOut) });
    harness.h.dispatch(toggleSound);
    await harness.goOnline();
    await harness.engine.refresh();
    expect(harness.server.calls).toBe(0);
    expect(harness.server.pages).toEqual([]);
    expect(harness.h.store.getState().sync.signedOut).toBe(true);
    expect(countOutbox(harness.h.db).pending).toBe(1);
    expect(lostReports(harness)).toHaveLength(1);
  });

  it('"Sign in again" checks the same session; once it is back the queue goes out', async () => {
    const session = fakeSession(SESSION_STATE.SignedOut);
    const harness = createEngineHarness({ session });
    harness.h.dispatch(toggleSound);
    await harness.goOnline();
    await harness.engine.signInAgain();
    expect(harness.server.calls).toBe(0);
    session.state = SESSION_STATE.Active;
    await harness.engine.signInAgain();
    expect(harness.h.store.getState().sync.signedOut).toBe(false);
    expect(countOutbox(harness.h.db).pending).toBe(0);
  });

  it('a session dropped while running stops sync', async () => {
    const harness = createEngineHarness();
    await harness.goOnline();
    harness.session.signOut();
    harness.h.dispatch(toggleSound);
    await harness.engine.refresh();
    expect(harness.server.received).toEqual([]);
    expect(harness.h.store.getState().sync.signedOut).toBe(true);
    expect(lostReports(harness)).toHaveLength(1);
  });

  it('"Discard" changes nothing without the session (the server would show no rows)', async () => {
    const harness = createEngineHarness();
    harness.server.answer = (c) => ({
      commandId: c.commandId,
      result: COMMAND_RESULT.Refused,
      refusalReason: REFUSAL_REASON.SettingsNotFound,
    });
    harness.h.dispatch(toggleSound);
    await harness.goOnline();
    harness.session.signOut();
    await harness.engine.discardUnsaved();
    expect(countOutbox(harness.h.db).quarantined).toBe(1);
    expect(harness.h.db.all('select sound_enabled from user_settings')).toEqual([
      { sound_enabled: 0 },
    ]);
  });

  it('an unreachable session is checked again before the next send', async () => {
    const session = fakeSession(SESSION_STATE.Unreachable);
    const harness = createEngineHarness({ session });
    harness.h.dispatch(toggleSound);
    await harness.goOnline();
    expect(harness.server.calls).toBe(0);
    expect(harness.h.store.getState().sync.signedOut).toBe(false);
    session.state = SESSION_STATE.Active;
    await harness.engine.refresh();
    expect(countOutbox(harness.h.db).pending).toBe(0);
  });
});
