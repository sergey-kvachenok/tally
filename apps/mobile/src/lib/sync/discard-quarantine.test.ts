import { COMMAND_KIND, COMMAND_SOURCE, REFUSAL_REASON } from '@tally/shared/commands';
import { COMMAND_RESULT } from '@tally/shared/model';
import { makeCommand, makeSettings, TEST_ID, testUuid } from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { countOutbox, enqueueCommand, markOutboxRefused } from '../db/outbox';
import { seedChanges } from '../db/testing/seed';
import { openMigratedNodeDb } from '../db/testing/node-local-db';
import { writeRowChanges } from '../db/write-row-changes';
import { TOAST_KIND } from '../store/toast-store';
import { discardQuarantine } from './discard-quarantine';
import { SYNC_ERROR_KIND } from './report-sync-error';
import { asServerRow, createEngineHarness } from './testing/engine-harness';

/** The settings row on the phone (the engine harness seeds it), the refusing server online. */
const setup = () => {
  const harness = createEngineHarness();
  harness.server.answer = (c) => ({
    commandId: c.commandId,
    result: COMMAND_RESULT.Refused,
    refusalReason: REFUSAL_REASON.SettingsNotFound,
  });
  return harness;
};

/** The dispatched commands go out and are quarantined; the toast area starts empty. */
const sendRefused = async (harness: ReturnType<typeof setup>) => {
  await harness.goOnline();
  harness.h.toasts.setState({ current: null });
};

const localRest = (db: ReturnType<typeof openMigratedNodeDb>) =>
  db.all('select user_id, default_rest_sec from user_settings');

const outboxRows = (db: ReturnType<typeof openMigratedNodeDb>) =>
  db.all('select * from outbox order by client_ts');

const restInput = (defaultRestSec: number) => ({
  kind: COMMAND_KIND.UpdateSettings,
  source: COMMAND_SOURCE.Ui,
  payload: { defaultRestSec },
});

const serverSettings = (defaultRestSec: number) =>
  asServerRow({ ...makeSettings({ defaultRestSec }), updatedAt: '2026-01-01T00:00:00.000Z' });

describe('"Discard" of the not-saved commands', () => {
  it("puts rows back to the server's copies, removes the commands, then offers Undo", async () => {
    const harness = setup();
    const { h, server, engine } = harness;
    h.dispatch(restInput(60));
    await sendRefused(harness);
    server.rows.user_settings = [serverSettings(150)];
    expect(localRest(h.db)).toEqual([{ user_id: TEST_ID.User, default_rest_sec: 60 }]);
    await engine.discardUnsaved();
    expect(localRest(h.db)).toEqual([{ user_id: TEST_ID.User, default_rest_sec: 150 }]);
    expect(countOutbox(h.db)).toEqual({ normal: 0, low: 0, quarantined: 0 });
    expect(h.store.getState().sync.quarantined).toBe(0);
    expect(h.store.getState().settings?.defaultRestSec).toBe(150);
    expect(h.toasts.getState().current).toMatchObject({ kind: TOAST_KIND.Restore });
  });

  it('a row the server does not have is deleted; Undo restores rows and outbox exactly', async () => {
    const harness = setup();
    const { h, engine } = harness;
    h.dispatch(restInput(60));
    h.dispatch(restInput(45));
    await sendRefused(harness);
    const before = { settings: localRest(h.db), outbox: outboxRows(h.db) };
    expect(before.outbox).toHaveLength(2);
    await engine.discardUnsaved();
    expect(localRest(h.db)).toEqual([]);
    const toast = h.toasts.getState().current;
    if (toast?.kind !== TOAST_KIND.Restore) throw new Error('a discard offers its Undo');
    toast.restore();
    expect({ settings: localRest(h.db), outbox: outboxRows(h.db) }).toEqual(before);
    expect(h.store.getState().sync.quarantined).toBe(2);
    expect(h.store.getState().settings?.defaultRestSec).toBe(45);
  });

  it('a "Retry" tapped while a discard runs is ignored', async () => {
    const harness = setup();
    const { h, server, engine } = harness;
    h.dispatch(restInput(60));
    await sendRefused(harness);
    const discarding = engine.discardUnsaved();
    engine.retryUnsaved();
    await discarding;
    await engine.refresh();
    expect(server.received).toHaveLength(1);
    expect(countOutbox(h.db)).toEqual({ normal: 0, low: 0, quarantined: 0 });
    expect(h.toasts.getState().current).toMatchObject({ kind: TOAST_KIND.Restore });
  });

  it('without the server nothing changes; the failure is reported and said', async () => {
    const harness = setup();
    const { h, server, engine, reported } = harness;
    h.dispatch(restInput(60));
    await sendRefused(harness);
    server.selectsFail = true;
    await engine.discardUnsaved();
    expect(localRest(h.db)).toEqual([{ user_id: TEST_ID.User, default_rest_sec: 60 }]);
    expect(countOutbox(h.db).quarantined).toBe(1);
    expect(h.toasts.getState().current).toMatchObject({ kind: TOAST_KIND.Info });
    expect(reported.map((r) => r.kind)).toContain(SYNC_ERROR_KIND.Quarantine);
  });
});

describe('discardQuarantine', () => {
  it('leaves a row alone while a pending command still touches it', async () => {
    const db = openMigratedNodeDb();
    writeRowChanges(db, seedChanges({ user_settings: [makeSettings()] }));
    const touched = [{ table: 'user_settings' as const, id: TEST_ID.User }];
    const update = (defaultRestSec: number, n: number) =>
      makeCommand(COMMAND_KIND.UpdateSettings, { defaultRestSec }, { commandId: testUuid(n) });
    enqueueCommand(db, update(60, 1), touched);
    enqueueCommand(db, update(45, 2), touched);
    markOutboxRefused(db, testUuid(1), REFUSAL_REASON.SettingsNotFound);
    const result = await discardQuarantine({
      db,
      selectByIds: () => Promise.resolve({ ok: true, rows: [] }),
      report: () => undefined,
    });
    expect(result).toMatchObject({ ok: true, discarded: 1 });
    expect(db.all('select user_id from user_settings')).toEqual([{ user_id: TEST_ID.User }]);
    expect(db.all('select command_id from outbox')).toEqual([{ command_id: testUuid(2) }]);
  });
});
