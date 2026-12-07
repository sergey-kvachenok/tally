import { COMMAND_KIND } from '@tally/shared/commands';
import { WEIGHT_UNIT } from '@tally/shared/model';
import { makeCommand, TEST_ID, TEST_NOW, testUuid } from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { SESSION_STATE } from './session';
import { fakeSession } from './testing/fake-session';
import { createEngineHarness } from './testing/engine-harness';
import { settle } from './testing/fakes';

// Realtime runs only with the stored user's session: the gateway subscribes only with its
// token, the engine stops the channel when the session is lost (and after stop()), starts it
// once when the session is back, and ignores a record that arrives without the session.

const start = makeCommand(
  COMMAND_KIND.StartWorkout,
  {
    workoutId: TEST_ID.Workout,
    templateId: null,
    templateVersionId: null,
    programRoundItemId: null,
    startedAt: TEST_NOW,
    defaultRestSec: 90,
    displayUnit: WEIGHT_UNIT.Kg,
  },
  { deviceId: TEST_ID.OtherDevice, commandId: testUuid(700) },
);

const record = {
  command_id: start.commandId,
  device_id: TEST_ID.OtherDevice,
  result: 'applied',
  applied_at: TEST_NOW,
  payload: start,
};

describe('Realtime and the session', () => {
  it('a session lost before the channel opened: nothing is subscribed', async () => {
    const harness = createEngineHarness();
    harness.session.signOut();
    await settle();
    expect(harness.server.listener).toBeNull();
  });

  it('a session the engine still believes but without a token subscribes nothing', async () => {
    const session = fakeSession(SESSION_STATE.Active);
    session.state = SESSION_STATE.Unreachable;
    const harness = createEngineHarness({ session });
    await settle();
    expect(harness.server.subscriptions).toBe(0);
  });

  it('a record that arrives after the session was lost is not applied', async () => {
    const harness = createEngineHarness();
    await settle();
    const deliver = harness.server.listener;
    harness.session.signOut();
    deliver?.(record);
    expect(harness.h.db.all('select id from workouts')).toEqual([]);
  });

  it('an engine stopped before the channel opened subscribes nothing', async () => {
    const harness = createEngineHarness();
    harness.engine.stop();
    await settle();
    expect(harness.server.subscriptions).toBe(0);
  });

  it('opens one channel when the session becomes active again', async () => {
    const session = fakeSession(SESSION_STATE.Unreachable);
    session.state = SESSION_STATE.Active;
    const harness = createEngineHarness({ session });
    await harness.goOnline();
    expect(harness.h.store.getState().sync.signedOut).toBe(false);
    expect(harness.server.subscriptions).toBe(1);
  });

  it('an engine stopped while "Sign in again" checks opens no channel', async () => {
    const session = fakeSession(SESSION_STATE.SignedOut);
    const harness = createEngineHarness({ session });
    session.state = SESSION_STATE.Active;
    const signingIn = harness.engine.signInAgain();
    harness.engine.stop();
    await signingIn;
    await settle();
    expect(harness.server.subscriptions).toBe(0);
  });
});
