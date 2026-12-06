import { COMMAND_KIND, COMMAND_SOURCE, REFUSAL_REASON } from '@tally/shared/commands';
import { MESSAGE_KEY } from '@tally/shared/i18n';
import { COMMAND_RESULT, WEIGHT_UNIT } from '@tally/shared/model';
import {
  fixedClock,
  makeCommand,
  makeSettings,
  TEST_ID,
  TEST_NOW,
  testUuid,
} from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { countPending } from '../db/outbox';
import { createSqliteReadModel } from '../db/sqlite-read-model';
import { seedChanges } from '../db/testing/seed';
import { writeRowChanges } from '../db/write-row-changes';
import { selectIsOfflineIndicatorOn } from '../store/selectors';
import { createHarness } from '../store/testing/harness';
import { startSyncEngine } from './sync-engine';
import { createFakeServer, fakeGateway, manualTimers, settle, TEST_INSTALL } from './testing/fakes';

const OFFLINE_COMMANDS = 50;

const setup = () => {
  const h = createHarness();
  writeRowChanges(h.db, seedChanges({ user_settings: [makeSettings()] }));
  const server = createFakeServer();
  let setOnline: (online: boolean) => void = () => undefined;
  const engine = startSyncEngine({
    db: h.db,
    store: h.store,
    toasts: h.toasts,
    userId: TEST_ID.User,
    deviceId: TEST_ID.Device,
    clock: fixedClock(),
    gateway: fakeGateway(server),
    install: TEST_INSTALL,
    watchNetwork: (onChange) => {
      setOnline = onChange;
      return () => undefined;
    },
    watchForeground: () => () => undefined,
    timers: manualTimers(),
  });
  const goOnline = async () => {
    server.online = true;
    setOnline(true);
    await settle();
  };
  return { h, server, engine, goOnline };
};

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
    expect(server.sinceSeen.length).toBeGreaterThan(0);
    expect(h.store.getState().sync.online).toBe(true);
  });

  it('surfaces a server refusal once as a toast, server-only codes too', async () => {
    const { h, server, engine, goOnline } = setup();
    server.answer = (c) => refusedAs(c.commandId, REFUSAL_REASON.ApplyFailed);
    h.dispatch(toggleSound(1));
    h.toasts.setState({ current: null });
    await goOnline();
    expect(h.toasts.getState().current).toMatchObject({
      kind: 'refusal',
      message: { key: MESSAGE_KEY.ToastCommandRefused },
    });
    h.toasts.setState({ current: null });
    await engine.refresh();
    expect(h.toasts.getState().current).toBeNull();
    expect(selectIsOfflineIndicatorOn(h.store.getState())).toBe(false);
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

  it('a second device_not_registered for the same command is a refusal', async () => {
    const { h, server, goOnline } = setup();
    server.answer = (c) => refusedAs(c.commandId, REFUSAL_REASON.DeviceNotRegistered);
    h.dispatch(toggleSound(1));
    h.toasts.setState({ current: null });
    await goOnline();
    expect(server.received).toHaveLength(2);
    expect(countPending(h.db).normal).toBe(0);
    expect(h.toasts.getState().current).toMatchObject({ kind: 'refusal' });
  });

  it('applies a Realtime command of another device to SQLite and the store', async () => {
    const { h, server, goOnline } = setup();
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
    server.listener?.({ device_id: TEST_ID.OtherDevice, result: 'applied', payload: start });
    expect(h.store.getState().workout?.id).toBe(TEST_ID.Workout);
  });

  it('stops listening on stop', () => {
    const { server, engine } = setup();
    engine.stop();
    expect(server.listener).toBeNull();
  });
});
