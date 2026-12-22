import { readFileSync } from 'node:fs';

import { COMMAND_KIND, COMMAND_SOURCE, REFUSAL_REASON } from '@tally/shared/commands';
import { TEST_ID, testIsoAt, testUuid } from '@tally/shared/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { readOutboxEntries } from '../../apps/mobile/src/lib/db/outbox';
import { queuedCommands } from '../../apps/mobile/src/lib/db/testing/queued-commands';
import { SYNC_CLASS } from '../../apps/mobile/src/lib/sync/outcome-class';
import { sentIds } from '../../apps/mobile/src/lib/sync/testing/recorded-batches';
import { SchemaDb } from './harness';
import { createPhone, differences, edit, type Phone, startApp } from './phone';
import { logOf, seedAccount, settingsRow } from './write-path';

// Requirements 8 «Сервер не принял изменение» against the server's own SQL: the phone is the
// production runtime (phone.ts), the server the replayed migrations. The refusal is caused by data
// alone, as on dev (docs/setup.md, "Causing a refused change on dev"): a row of the command log says
// that the waiting command was refused, and apply_commands answers it from there.

/** The scripts docs/setup.md runs on dev. */
const devScript = (name: string): string =>
  readFileSync(new URL(`../dev/${name}.sql`, import.meta.url), 'utf8');
const REFUSE_SQL = devScript('refuse-waiting-command');
const REMOVE_SQL = devScript('remove-caused-refusals');

describe('a refused change', () => {
  let db: SchemaDb;
  let phone: Phone;
  beforeEach(async () => {
    db = await SchemaDb.create();
    await db.admin('insert into auth.users (id) values ($1)', [TEST_ID.User]);
    let seconds = -1;
    phone = createPhone(db, () => new Date(testIsoAt((seconds += 1))));
    // The phone is registered and the server has its row before anything is refused.
    expect(await phone.runtime.syncOnce()).toEqual({ done: true });
  });
  afterEach(async () => db.close());

  /** Makes the server answer the waiting command `id` with a refusal. */
  const refuseOnServer = async (id: string): Promise<void> => {
    const entry = readOutboxEntries(phone.local).find(({ commandId }) => commandId === id);
    await db.admin(REFUSE_SQL, [TEST_ID.User, String(entry?.envelope)]);
  };

  /** Three edits made without a network, the middle one refused by the server. */
  const refuseMiddle = async () => {
    const unit = edit(phone, { weightUnit: 'lb' });
    const theme = edit(phone, { theme: 'night' });
    const timer = edit(phone, { restTimerEnabled: false });
    await refuseOnServer(theme);
    expect(await phone.runtime.syncOnce()).toMatchObject({ cls: SYNC_CLASS.RuleRefusal });
    return { unit, theme, timer };
  };

  it('in the middle of a batch: what was before it is applied, what is after it waits', async () => {
    const { theme, timer } = await refuseMiddle();
    expect(queuedCommands(phone.local)).toEqual([
      [theme, REFUSAL_REASON.InvalidPayload],
      [timer, null],
    ]);
    expect(await settingsRow(db, TEST_ID.User)).toMatchObject({
      weight_unit: 'lb',
      theme: 'chalk',
      rest_timer_enabled: true,
    });
    expect(phone.settings()).toMatchObject({ theme: 'night', restTimerEnabled: false });
  });

  it('«Повторить»: applied under a new id with what waited, and the inserted row goes', async () => {
    const { theme, timer } = await refuseMiddle();
    phone.runtime.refusal.retry();
    const [again] = queuedCommands(phone.local).map(([id]) => id);
    expect(again).not.toBe(theme);
    expect(await phone.runtime.syncOnce()).toEqual({ done: true });
    expect(sentIds(phone.server.calls).slice(-2)).toEqual([again, timer]);
    expect(await differences(db, phone)).toEqual([]);
    expect(await settingsRow(db, TEST_ID.User)).toMatchObject({
      theme: 'night',
      rest_timer_enabled: false,
    });
    expect(await db.admin(REMOVE_SQL, [TEST_ID.User, [theme]])).toEqual([{ command_id: theme }]);
    expect(await db.admin(REMOVE_SQL, [TEST_ID.User, [theme]])).toEqual([]);
    expect((await logOf(db, TEST_ID.User)).map((row) => row.refusal_reason)).toEqual([
      null,
      null,
      null,
    ]);
  });

  it('is taken out of its own account only, the other fields of the log its command’s', async () => {
    const theme = edit(phone, { theme: 'night' });
    const [entry] = readOutboxEntries(phone.local);
    const command = JSON.parse(String(entry?.envelope)) as Record<string, unknown>;
    await refuseOnServer(theme);
    const other = { ...command, deviceId: testUuid(77) };
    await seedAccount(db, TEST_ID.OtherUser, { device: other.deviceId });
    await db.admin(REFUSE_SQL, [TEST_ID.OtherUser, JSON.stringify(other)]);
    await db.admin(REMOVE_SQL, [TEST_ID.User, [theme]]);
    expect(
      await db.admin(
        `select user_id, command_id, device_id, kind, source, client_ts, envelope, refusal_reason
         from public.command_log where command_id = $1`,
        [theme],
      ),
    ).toEqual([
      {
        user_id: TEST_ID.OtherUser,
        command_id: theme,
        device_id: other.deviceId,
        kind: COMMAND_KIND.UpdateSettings,
        source: COMMAND_SOURCE.Ui,
        client_ts: new Date(String(command.clientTs)),
        envelope: other,
        refusal_reason: REFUSAL_REASON.InvalidPayload,
      },
    ]);
  });

  it('«Убрать»: the phone holds the server’s row, after the sending and after a restart', async () => {
    const { timer } = await refuseMiddle();
    await phone.runtime.refusal.discard();
    expect(phone.settings()).toMatchObject({
      weightUnit: 'lb',
      theme: 'chalk',
      restTimerEnabled: false,
    });
    // Only the waiting change is not there yet, with the time it brings.
    expect(await differences(db, phone)).toEqual(['restTimerEnabled', 'clientTs']);
    expect(await phone.runtime.syncOnce()).toEqual({ done: true });
    expect(sentIds(phone.server.calls).at(-1)).toBe(timer);
    expect(queuedCommands(phone.local)).toEqual([]);
    expect(await differences(db, phone)).toEqual([]);
    phone = startApp(phone);
    expect(await phone.runtime.syncOnce()).toEqual({ done: true });
    expect(await differences(db, phone)).toEqual([]);
    expect(phone.store.getState().settings).toMatchObject({ theme: 'chalk' });
  });

  it('«Убрать», «Отменить» after the waiting change was sent, «Повторить»: both are kept', async () => {
    const { theme } = await refuseMiddle();
    await phone.runtime.refusal.discard();
    const { current } = phone.toasts.getState();
    expect(await phone.runtime.syncOnce()).toEqual({ done: true });
    if (current?.kind !== 'discarded') throw new Error('no «Отменить»');
    current.undo();
    expect(queuedCommands(phone.local)).toEqual([[theme, REFUSAL_REASON.InvalidPayload]]);
    phone.runtime.refusal.retry();
    expect(await phone.runtime.syncOnce()).toEqual({ done: true });
    expect(await differences(db, phone)).toEqual([]);
    expect(await settingsRow(db, TEST_ID.User)).toMatchObject({
      theme: 'night',
      rest_timer_enabled: false,
    });
  });
});
