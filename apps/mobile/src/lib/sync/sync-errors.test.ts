import { COMMAND_KIND, COMMAND_SOURCE } from '@tally/shared/commands';
import { COMMAND_RESULT } from '@tally/shared/model';
import { makeCommand, TEST_ID } from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { enqueueCommand } from '../db/outbox';
import { SYNC_ERROR_KIND } from './report-sync-error';
import { createEngineHarness } from './testing/engine-harness';
import { TEST_INSTALL } from './testing/fakes';
import { createPullHarness } from './testing/pull-harness';

// Degradation is loud: every failure the engine drops lands in its error sink exactly once.

const toggleSound = {
  kind: COMMAND_KIND.UpdateSettings,
  source: COMMAND_SOURCE.Ui,
  payload: { soundEnabled: false },
};

const kinds = (reported: { kind: string }[]) => reported.map((r) => r.kind);

describe('sync engine: the error sink', () => {
  it('reports a failed flush once', async () => {
    const { h, server, goOnline, reported } = createEngineHarness();
    server.answer = () => ({ commandId: null, result: COMMAND_RESULT.Applied });
    h.dispatch(toggleSound);
    await goOnline();
    expect(kinds(reported)).toEqual([SYNC_ERROR_KIND.Flush]);
  });

  it('reports a failed pull once', async () => {
    const { server, goOnline, reported } = createEngineHarness();
    server.selectsFail = true;
    await goOnline();
    expect(kinds(reported)).toEqual([SYNC_ERROR_KIND.Pull]);
  });

  it('reports a device that cannot register (unknown platform) once', async () => {
    const harness = createEngineHarness({ ...TEST_INSTALL, platform: null });
    harness.h.dispatch(toggleSound);
    await harness.goOnline();
    expect(kinds(harness.reported)).toEqual([SYNC_ERROR_KIND.DeviceRegistration]);
    expect(harness.server.received).toEqual([]);
  });

  it('reports an unreadable outbox row once and still pulls', async () => {
    const { db, pull, reported } = createPullHarness();
    enqueueCommand(
      db,
      makeCommand(COMMAND_KIND.DiscardWorkout, { workoutId: TEST_ID.Workout }),
      [],
    );
    db.run("UPDATE outbox SET touched = '{'");
    expect((await pull()).ok).toBe(true);
    expect((await pull()).ok).toBe(true);
    expect(reported).toEqual([SYNC_ERROR_KIND.CorruptOutboxRow]);
  });
});
