import { COMMAND_KIND, COMMAND_SOURCE } from '@tally/shared/commands';
import { COMMAND_RESULT } from '@tally/shared/model';
import { isoAfter, makeCommand, TEST_ID, TEST_NOW } from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { enqueueCommand } from '../db/outbox';
import { PULL_BOUND_LAG_WARN_MS } from './constants';
import { SYNC_ERROR_KIND } from './report-sync-error';
import { createEngineHarness } from './testing/engine-harness';
import { TEST_INSTALL } from './testing/fakes';
import { createPullHarness } from './testing/pull-harness';

// Degradation is loud: every failure the engine drops lands in its error sink once, never
// once per retry (flush-report.ts).

const toggleSound = {
  kind: COMMAND_KIND.UpdateSettings,
  source: COMMAND_SOURCE.Ui,
  payload: { soundEnabled: false },
};

const MS_PER_SECOND = 1000;

const kinds = (reported: { kind: string }[]) => reported.map((r) => r.kind);

describe('sync engine: the error sink', () => {
  it('a failed send waits for the limit (save-retry.test.ts): nothing per flush', async () => {
    const { h, server, goOnline, reported } = createEngineHarness();
    server.answer = () => ({ commandId: null, result: COMMAND_RESULT.Applied });
    h.dispatch(toggleSound);
    await goOnline();
    expect(kinds(reported)).toEqual([]);
  });

  it('reports a failed pull once', async () => {
    const { server, goOnline, reported } = createEngineHarness();
    server.selectsFail = true;
    await goOnline();
    expect(kinds(reported)).toEqual([SYNC_ERROR_KIND.Pull]);
  });

  it('reports a device that cannot register (unknown platform) once per run', async () => {
    const harness = createEngineHarness({ install: { ...TEST_INSTALL, platform: null } });
    harness.h.dispatch(toggleSound);
    await harness.goOnline();
    await harness.engine.refresh();
    await harness.engine.refresh();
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

  it('reports once per pull a bound that trails the clock by more than a minute', async () => {
    const { server, engine, goOnline, reported } = createEngineHarness();
    server.bound = isoAfter(TEST_NOW, -PULL_BOUND_LAG_WARN_MS / MS_PER_SECOND - 1);
    await goOnline();
    expect(kinds(reported)).toEqual([SYNC_ERROR_KIND.PullBoundLag]);
    await engine.pull();
    expect(kinds(reported)).toEqual([SYNC_ERROR_KIND.PullBoundLag, SYNC_ERROR_KIND.PullBoundLag]);
  });
});
