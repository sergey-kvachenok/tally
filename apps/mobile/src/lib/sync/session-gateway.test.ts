import { COMMAND_KIND, COMMAND_SOURCE, REFUSAL_REASON } from '@tally/shared/commands';
import { COMMAND_RESULT, TABLE_NAME } from '@tally/shared/model';
import { TEST_ID, TEST_NOW } from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { countOutbox } from '../db/outbox';
import { deferRow } from '../db/pull-deferred';
import { SYNC_ERROR_KIND } from './report-sync-error';
import { SESSION_STATE } from './session';
import { fakeSession } from './testing/fake-session';
import { createEngineHarness } from './testing/engine-harness';

// Without a session of the stored user, supabase-js would send the anon key and RLS would
// answer "no rows": nothing may read that as "the server has none". Every call checks the
// session first (session-gateway.ts); pull and send stop with it.

const editSettings = {
  kind: COMMAND_KIND.UpdateSettings,
  source: COMMAND_SOURCE.Ui,
  payload: { soundEnabled: false },
};

/** The settings row on the phone (the engine harness seeds it). */
const withSettings = () => createEngineHarness();

/** The token is gone (a refresh failed for lack of network); the gate has not noticed yet. */
const loseTokenQuietly = (harness: ReturnType<typeof withSettings>) => {
  harness.session.state = SESSION_STATE.Unreachable;
  harness.server.anonymous = true;
};

const settingsCount = (harness: ReturnType<typeof withSettings>) =>
  harness.h.db.all('select user_id from user_settings').length;

describe('calls without the session of the stored user', () => {
  it('"Discard" deletes nothing when the server would answer an anonymous read with []', async () => {
    const harness = withSettings();
    harness.server.answer = (c) => ({
      commandId: c.commandId,
      result: COMMAND_RESULT.Refused,
      refusalReason: REFUSAL_REASON.SettingsNotFound,
    });
    harness.h.dispatch(editSettings);
    await harness.goOnline();
    loseTokenQuietly(harness);
    await harness.engine.discardUnsaved();
    expect(settingsCount(harness)).toBe(1);
    expect(countOutbox(harness.h.db).quarantined).toBe(1);
  });

  it('the deferred retry deletes nothing either', async () => {
    const harness = withSettings();
    await harness.goOnline();
    deferRow(harness.h.db, {
      table: TABLE_NAME.UserSettings,
      id: TEST_ID.User,
      clientTs: TEST_NOW,
    });
    loseTokenQuietly(harness);
    await harness.engine.refresh();
    expect(settingsCount(harness)).toBe(1);
  });

  it("another account's session: nothing sent or pulled", async () => {
    const session = fakeSession(SESSION_STATE.SignedOut);
    const harness = createEngineHarness({ session });
    harness.h.dispatch(editSettings);
    await harness.goOnline();
    await harness.engine.refresh();
    expect(harness.server.calls).toBe(0);
    expect(harness.server.pages).toEqual([]);
  });

  it('signed out with an empty outbox: no pull is even tried', async () => {
    const harness = createEngineHarness({ session: fakeSession(SESSION_STATE.SignedOut) });
    await harness.goOnline();
    await harness.engine.refresh();
    expect(harness.server.pages).toEqual([]);
    expect(harness.reported.map((r) => r.kind)).not.toContain(SYNC_ERROR_KIND.Pull);
  });

  it('calls refused for want of the session are not reported as pull or registration', async () => {
    const harness = withSettings();
    harness.session.state = SESSION_STATE.Unreachable;
    await harness.goOnline();
    await harness.engine.pull();
    const kinds = harness.reported.map((r) => r.kind);
    expect(kinds).not.toContain(SYNC_ERROR_KIND.Pull);
    expect(kinds).not.toContain(SYNC_ERROR_KIND.DeviceRegistration);
  });
});
