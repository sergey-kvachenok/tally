import { COMMAND_KIND, COMMAND_SOURCE, REFUSAL_REASON } from '@tally/shared/commands';
import { COMMAND_RESULT, WEIGHT_UNIT } from '@tally/shared/model';
import { makeCommand, TEST_ID, TEST_NOW, testIsoAt, testUuid } from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { countOutbox, countPending } from '../db/outbox';
import { SYNC_META_KEY, writeSyncMeta } from '../db/sync-meta';
import { createSqliteReadModel } from '../db/sqlite-read-model';
import { selectIsOfflineIndicatorOn } from '../store/selectors';
import { COMMAND_LOG_TABLE } from './constants';
import { createEngineHarness } from './testing/engine-harness';

const OFFLINE_COMMANDS = 50;

const setup = createEngineHarness;

const toggleSound = (n: number) => ({
  kind: COMMAND_KIND.UpdateSettings,
  source: COMMAND_SOURCE.Ui,
  payload: { soundEnabled: n % 2 === 0 },
});

const refusedAs = (commandId: string, refusalReason: string) => ({
  commandId,
  result: COMMAND_RESULT.Refused,
  refusalReason,
});

describe('sync engine', () => {
  it('keeps 50 offline commands, shows the indicator, then drains them when online', async () => {
    const { h, server, goOnline } = setup();
    for (let n = 1; n <= OFFLINE_COMMANDS; n += 1) expect(h.dispatch(toggleSound(n)).ok).toBe(true);
    expect(countPending(h.db).normal).toBe(OFFLINE_COMMANDS);
    expect(createSqliteReadModel(h.db, TEST_ID.User).getSettings(TEST_ID.User)?.soundEnabled).toBe(
      true,
    );
    expect(selectIsOfflineIndicatorOn(h.store.getState())).toBe(true);
    await goOnline();
    expect(server.received).toHaveLength(OFFLINE_COMMANDS);
    const sent = server.received.map((c) => c.clientTs);
    expect(sent).toEqual([...sent].sort());
    expect(countPending(h.db)).toEqual({ normal: 0, low: 0 });
    expect(selectIsOfflineIndicatorOn(h.store.getState())).toBe(false);
  });

  it('pulls after the outbox is empty and records the bookmark in the store', async () => {
    const { h, server, goOnline } = setup();
    await goOnline();
    expect(server.pages.length).toBeGreaterThan(0);
    expect(h.store.getState().sync.online).toBe(true);
  });

  it('keeps a command the server could not apply and sends it again, never quarantined', async () => {
    const { h, server, engine, goOnline } = setup();
    server.answer = (c) => refusedAs(c.commandId, REFUSAL_REASON.ApplyFailed);
    h.dispatch(toggleSound(1));
    h.dispatch(toggleSound(2));
    h.toasts.setState({ current: null });
    await goOnline();
    expect(countOutbox(h.db)).toEqual({ normal: 2, low: 0, quarantined: 0 });
    expect(h.store.getState().sync).toMatchObject({ pendingNormal: 2, quarantined: 0 });
    expect(h.toasts.getState().current).toBeNull();
    server.answer = (c) => ({ commandId: c.commandId, result: COMMAND_RESULT.Applied });
    await engine.refresh();
    const ids = server.received.map((c) => c.commandId);
    expect(ids.slice(-2)).toEqual(ids.slice(0, 2));
    expect(countOutbox(h.db)).toEqual({ normal: 0, low: 0, quarantined: 0 });
  });

  it('registers the device before the first send, once', async () => {
    const { h, server, engine, goOnline } = setup();
    const devicesAtSend: number[] = [];
    server.answer = (c) => {
      devicesAtSend.push(server.devices.length);
      return { commandId: c.commandId, result: COMMAND_RESULT.Applied };
    };
    h.dispatch(toggleSound(1));
    await goOnline();
    h.dispatch(toggleSound(2));
    await engine.refresh();
    expect(devicesAtSend).toEqual([1, 1]);
    expect(server.devices[0]).toMatchObject({ id: TEST_ID.Device, userId: TEST_ID.User });
  });

  it('on device_not_registered registers again and resends the command once', async () => {
    const { h, server, goOnline } = setup();
    server.answer = (c) =>
      server.devices.length < 2
        ? refusedAs(c.commandId, REFUSAL_REASON.DeviceNotRegistered)
        : { commandId: c.commandId, result: COMMAND_RESULT.Applied };
    h.dispatch(toggleSound(1));
    h.toasts.setState({ current: null });
    await goOnline();
    expect(server.devices).toHaveLength(2);
    expect(server.received).toHaveLength(2);
    expect(countPending(h.db).normal).toBe(0);
    expect(h.toasts.getState().current).toBeNull();
  });

  it('a second device_not_registered for the same command quarantines it', async () => {
    const { h, server, goOnline } = setup();
    server.answer = (c) => refusedAs(c.commandId, REFUSAL_REASON.DeviceNotRegistered);
    h.dispatch(toggleSound(1));
    h.toasts.setState({ current: null });
    await goOnline();
    expect(server.received).toHaveLength(2);
    expect(countOutbox(h.db)).toEqual({ normal: 0, low: 0, quarantined: 1 });
    expect(h.store.getState().sync.quarantined).toBe(1);
  });

  it('applies a Realtime command of another device to SQLite and the store', async () => {
    const { h, server, goOnline, engine, reported } = setup();
    await goOnline();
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
      command_id: testUuid(700),
      device_id: TEST_ID.OtherDevice,
      result: 'applied',
      applied_at: TEST_NOW,
      payload: start,
    };
    server.listener?.(record);
    expect(h.store.getState().workout?.id).toBe(TEST_ID.Workout);
    // The pull's command-log replay skips what Realtime already applied.
    writeSyncMeta(h.db, `${SYNC_META_KEY.LastPullAt}:${COMMAND_LOG_TABLE}`, testIsoAt(-60));
    server.rows[COMMAND_LOG_TABLE] = [record];
    expect(await engine.pull()).toMatchObject({ ok: true, commands: 1 });
    expect(reported).toEqual([]);
  });

  it('stops listening on stop', () => {
    const { server, engine } = setup();
    engine.stop();
    expect(server.listener).toBeNull();
  });
});
