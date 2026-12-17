import { REFUSAL_REASON } from '@tally/shared/commands';
import { COMMAND_RESULT } from '@tally/shared/model';
import { fixedClock, TEST_ID, TEST_NOW, testUuid } from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { readSyncMeta, SYNC_META_KEY, writeSyncMeta } from '../db/sync-meta';
import { openMigratedNodeDb } from '../db/testing/node-local-db';
import { createDeviceRegistrar, flushAsRegistered, type InstallInfo } from './device-registration';
import { type FlushResult, SENDER_FAILURE } from './outbox-sender';
import { createFakeServer, TEST_INSTALL } from './testing/fakes';
import { fakeGateway } from './testing/fake-gateway';

const setup = (install: InstallInfo = TEST_INSTALL) => {
  const db = openMigratedNodeDb();
  const server = createFakeServer();
  server.online = true;
  const deps = {
    db,
    gateway: fakeGateway(server),
    userId: TEST_ID.User,
    deviceId: TEST_ID.Device,
    clock: fixedClock(),
    install,
  };
  return { db, server, registrar: createDeviceRegistrar(deps) };
};

const refusedOutcome = (n: number, refusalReason: string) => ({
  commandId: testUuid(n),
  result: COMMAND_RESULT.Refused,
  refusalReason,
});

describe('device registration', () => {
  it('upserts the devices row once per user and remembers it', async () => {
    const { db, server, registrar } = setup();
    expect(await registrar.ensure()).toEqual({ ok: true });
    expect(await registrar.ensure()).toEqual({ ok: true });
    expect(server.devices).toEqual([
      {
        id: TEST_ID.Device,
        userId: TEST_ID.User,
        platform: TEST_INSTALL.platform,
        appVersion: TEST_INSTALL.appVersion,
        lastSeenAt: TEST_NOW,
      },
    ]);
    expect(readSyncMeta(db, SYNC_META_KEY.DeviceRegisteredFor)).toBe(TEST_ID.User);
  });

  it('registers again for another user, or after forget', async () => {
    const { db, server, registrar } = setup();
    writeSyncMeta(db, SYNC_META_KEY.DeviceRegisteredFor, TEST_ID.OtherUser);
    await registrar.ensure();
    registrar.forget();
    await registrar.ensure();
    expect(server.devices).toHaveLength(2);
  });

  it('keeps no mark when the upsert fails, so the next send tries again', async () => {
    const { db, server, registrar } = setup();
    server.online = false;
    expect(await registrar.ensure()).toEqual({ ok: false, detail: 'offline' });
    expect(readSyncMeta(db, SYNC_META_KEY.DeviceRegisteredFor)).toBeNull();
    server.online = true;
    expect(await registrar.ensure()).toEqual({ ok: true });
  });

  it('refuses loudly without a known app version', async () => {
    const { server, registrar } = setup({ ...TEST_INSTALL, appVersion: null });
    expect((await registrar.ensure()).ok).toBe(false);
    expect(server.devices).toEqual([]);
  });

  it('asks to resend a device_not_registered command once, nothing else', () => {
    const { registrar } = setup();
    const unknownDevice = refusedOutcome(1, REFUSAL_REASON.DeviceNotRegistered);
    expect(registrar.shouldResend(unknownDevice)).toBe(true);
    expect(registrar.shouldResend(unknownDevice)).toBe(false);
    expect(registrar.shouldResend(refusedOutcome(2, REFUSAL_REASON.SettingsNotFound))).toBe(false);
  });
});

describe('flushAsRegistered', () => {
  const sent: FlushResult = { ok: true, confirmed: 1, quarantined: 0 };
  const resend: FlushResult = { ok: false, failure: SENDER_FAILURE.Resend, detail: '' };

  it('sends nothing while the device cannot be registered', async () => {
    const { server, registrar } = setup();
    server.online = false;
    let flushes = 0;
    const result = await flushAsRegistered(registrar, () => {
      flushes += 1;
      return Promise.resolve(sent);
    })();
    expect(result).toMatchObject({ ok: false, failure: SENDER_FAILURE.Unregistered });
    expect(flushes).toBe(0);
  });

  it('on resend registers again and flushes once more', async () => {
    const { server, registrar } = setup();
    const answers = [resend, sent];
    const result = await flushAsRegistered(registrar, () =>
      Promise.resolve(answers.shift() ?? resend),
    )();
    expect(result).toEqual(sent);
    expect(server.devices).toHaveLength(2);
  });
});
