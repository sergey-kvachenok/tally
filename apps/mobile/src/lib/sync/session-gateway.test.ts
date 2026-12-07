import { COMMAND_KIND, COMMAND_SOURCE, REFUSAL_REASON } from '@tally/shared/commands';
import { COMMAND_RESULT, TABLE_NAME } from '@tally/shared/model';
import {
  makeSet,
  makeWorkout,
  makeWorkoutExercise,
  TEST_ID,
  TEST_NOW,
} from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { countOutbox } from '../db/outbox';
import { deferRow } from '../db/pull-deferred';
import { seedChanges } from '../db/testing/seed';
import { writeRowChanges } from '../db/write-row-changes';
import { SYNC_ERROR_KIND } from './report-sync-error';
import { SESSION_STATE } from './session';
import { fakeSession } from './testing/fake-session';
import { createEngineHarness } from './testing/engine-harness';
import { settle } from './testing/fakes';

// Without a session of the stored user, supabase-js would send the anon key and RLS would
// answer "no rows": nothing may read that as "the server has none". Every call checks the
// session first (session-gateway.ts); Realtime, pull and send stop with it.

const editSet = {
  kind: COMMAND_KIND.EditSet,
  source: COMMAND_SOURCE.Ui,
  payload: { setId: TEST_ID.Set, workoutExerciseId: TEST_ID.Card, weightKg: 60 },
};

/** A workout with one set on the phone; the server knows the set too. */
const withSet = () => {
  const harness = createEngineHarness();
  const rows = { workouts: [makeWorkout()], workout_exercises: [makeWorkoutExercise()] };
  writeRowChanges(harness.h.db, seedChanges({ ...rows, sets: [makeSet()] }));
  return harness;
};

/** The token is gone (a refresh failed for lack of network); the gate has not noticed yet. */
const loseTokenQuietly = (harness: ReturnType<typeof withSet>) => {
  harness.session.state = SESSION_STATE.Unreachable;
  harness.server.anonymous = true;
};

const setCount = (harness: ReturnType<typeof withSet>) =>
  harness.h.db.all('select id from sets').length;

describe('calls without the session of the stored user', () => {
  it('"Discard" deletes nothing when the server would answer an anonymous read with []', async () => {
    const harness = withSet();
    harness.server.answer = (c) => ({
      commandId: c.commandId,
      result: COMMAND_RESULT.Refused,
      refusalReason: REFUSAL_REASON.SetNotFound,
    });
    harness.h.dispatch(editSet);
    await harness.goOnline();
    loseTokenQuietly(harness);
    await harness.engine.discardUnsaved();
    expect(setCount(harness)).toBe(1);
    expect(countOutbox(harness.h.db).quarantined).toBe(1);
  });

  it('the deferred retry deletes nothing either', async () => {
    const harness = withSet();
    await harness.goOnline();
    deferRow(harness.h.db, { table: TABLE_NAME.Sets, id: TEST_ID.Set, clientTs: TEST_NOW });
    loseTokenQuietly(harness);
    await harness.engine.refresh();
    expect(setCount(harness)).toBe(1);
  });

  it("another account's session: nothing subscribed, sent or pulled", async () => {
    const session = fakeSession(SESSION_STATE.SignedOut);
    const harness = createEngineHarness({ session });
    harness.h.dispatch(editSet);
    await harness.goOnline();
    await harness.engine.refresh();
    expect(harness.server.listener).toBeNull();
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

  it('Realtime stops when the session is lost and starts again when it is back', async () => {
    const harness = createEngineHarness();
    await settle();
    expect(harness.server.listener).not.toBeNull();
    harness.session.signOut();
    expect(harness.server.listener).toBeNull();
    harness.session.state = SESSION_STATE.Active;
    await harness.engine.signInAgain();
    await settle();
    expect(harness.server.listener).not.toBeNull();
  });

  it('calls refused for want of the session are not reported as pull or registration', async () => {
    const harness = withSet();
    harness.session.state = SESSION_STATE.Unreachable;
    await harness.goOnline();
    await harness.engine.pull();
    const kinds = harness.reported.map((r) => r.kind);
    expect(kinds).not.toContain(SYNC_ERROR_KIND.Pull);
    expect(kinds).not.toContain(SYNC_ERROR_KIND.DeviceRegistration);
  });
});
