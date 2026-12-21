import {
  type Clock,
  COMMAND_KIND,
  type CommandOutcome,
  COMMAND_SOURCE,
  SERVER_REFUSAL,
  type SentCommand,
  toSentCommand,
} from '@tally/shared/commands';
import type { PayloadOf } from '@tally/shared/commands';
import { DEFAULT_SETTINGS } from '@tally/shared/model';
import {
  fixedClock,
  makeCommand,
  TEST_ID,
  TEST_NOW,
  testIsoAt,
  testUuid,
} from '@tally/shared/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { countOutbox, enqueueCommand } from '../../apps/mobile/src/lib/db/outbox';
import { OUTBOX_BATCH_SIZE } from '../../apps/mobile/src/lib/sync/constants';
import { SYNC_CLASS, SYNC_STOP } from '../../apps/mobile/src/lib/sync/outcome-class';
import { queuedCommands } from '../../apps/mobile/src/lib/db/testing/queued-commands';
import { FAILING_THEME, failWith, injectFailure } from './fail-on-marker';
import { type Row, SchemaDb } from './harness';
import { createPhone, differences, type Phone } from './phone';
import { logOf, settingsRow } from './write-path';

// Acceptance 2v: the phone's queue, sent by the phone's own code, ends on the server in the
// phone's rows, and a replay changes nothing (.claude/rules/state-model.md, "Convergence and
// idempotency are proved once"). The phone is the production runtime; the server is the replayed
// migrations behind the Data API stand-in (phone.ts, postgrest-stand-in.ts). The expected rows
// are spelled from the edits made, never computed by the code under test.

const APPLY = 'apply_commands';
const REGISTER = 'register_device';

type Patch = PayloadOf<typeof COMMAND_KIND.UpdateSettings>;
const edit = (phone: Phone, patch: Patch) => {
  const result = phone.runtime.dispatch({
    kind: COMMAND_KIND.UpdateSettings,
    source: COMMAND_SOURCE.Ui,
    payload: patch,
  });
  if (!result.ok) throw new Error(`the edit was not applied: ${result.reason}`);
  return result.command.commandId;
};

const sentIds = (phone: Phone) =>
  phone.server.calls
    .filter((call) => call.rpc === APPLY)
    .flatMap((call) => (call.args.commands as SentCommand[]).map((command) => command.commandId));

/** The outcomes the server gave in each answer to a batch, in order. */
const outcomesOf = (phone: Phone) =>
  phone.server.calls
    .filter((call) => call.rpc === APPLY)
    .map((call) => (call.answer as { results: CommandOutcome[] }).results);

/** Loses the answer of the first batch, once the server committed it. */
const loseFirstBatchAnswer = (phone: Phone) => {
  let lost = false;
  phone.server.afterEach((call) => {
    if (call.rpc === APPLY && !lost) {
      lost = true;
      phone.server.loseNextAnswer();
    }
    return Promise.resolve();
  });
};

/** A clock that answers the given instants in turn (the runtime's start reads the first). */
const clockOf = (...instants: string[]): Clock => {
  let next = 0;
  return () => new Date(instants[Math.min((next += 1), instants.length) - 1] ?? TEST_NOW);
};

describe('the phone’s queue on the server', () => {
  let db: SchemaDb;
  beforeEach(async () => {
    db = await SchemaDb.create();
    await db.admin('insert into auth.users (id) values ($1)', [TEST_ID.User]);
  });
  afterEach(async () => db.close());

  it('ends in the phone’s rows: first the seed, then every edit in dispatch order', async () => {
    // One clientTs for every edit and ids that sort against dispatch order: only the dispatch
    // order makes the last edit win.
    const phone = createPhone(db, fixedClock());
    const seeded: (Row | undefined)[] = [];
    phone.server.afterEach(async (call) => {
      if (call.rpc === REGISTER) seeded.push(await settingsRow(db, TEST_ID.User));
    });
    const themes = ['night', 'clay', 'chalk'] as const;
    const dispatched = Array.from({ length: OUTBOX_BATCH_SIZE + 5 }, (_, n) =>
      edit(phone, { theme: themes[n % themes.length] ?? 'night', restTimerEnabled: n % 2 === 0 }),
    );
    expect(await phone.runtime.syncOnce()).toEqual({ done: true });
    // Registration made the account's row of the phone's first one: the defaults, no edit.
    expect(seeded[0]).toMatchObject({
      theme: DEFAULT_SETTINGS.theme,
      rest_timer_enabled: DEFAULT_SETTINGS.restTimerEnabled,
    });
    expect(phone.server.calls.map((call) => call.rpc)).toEqual([REGISTER, APPLY, APPLY]);
    expect(sentIds(phone)).toEqual(dispatched);
    // 55 edits: the last (n = 54) is theme index 0 and an even n.
    expect(await settingsRow(db, TEST_ID.User)).toMatchObject({
      theme: 'night',
      rest_timer_enabled: true,
    });
    expect(await differences(db, phone)).toEqual([]);
    expect(await logOf(db, TEST_ID.User)).toEqual(
      [...dispatched].sort().map((id) => ({ command_id: id, refusal_reason: null })),
    );
    expect(countOutbox(phone.local)).toEqual({ pending: 0, refused: 0 });
  });

  it('would not converge if the commands lost their row changes', async () => {
    const phone = createPhone(db, fixedClock());
    edit(phone, { theme: 'night' });
    phone.server.rewrite((call) =>
      call.rpc === APPLY
        ? {
            ...call,
            args: {
              commands: (call.args.commands as SentCommand[]).map((c) => ({ ...c, changes: [] })),
            },
          }
        : call,
    );
    expect(await phone.runtime.syncOnce()).toEqual({ done: true });
    expect(await differences(db, phone)).toContain('theme');
  });

  it('keeps an edit the server refused off the server, and on the phone', async () => {
    await injectFailure(db);
    // A refusal of the data (class 22): logged invalid_payload, the edits before it kept.
    await failWith(db, '22023');
    const phone = createPhone(db, clockOf(TEST_NOW, testIsoAt(1), testIsoAt(2), testIsoAt(3)));
    const night = edit(phone, { theme: 'night' });
    const refused = edit(phone, { theme: FAILING_THEME });
    const waiting = edit(phone, { restTimerEnabled: false });
    expect(await phone.runtime.syncOnce()).toEqual({
      done: false,
      cls: SYNC_CLASS.RuleRefusal,
      stop: SYNC_STOP.Held,
    });
    expect(await settingsRow(db, TEST_ID.User)).toMatchObject({
      theme: 'night',
      rest_timer_enabled: DEFAULT_SETTINGS.restTimerEnabled,
    });
    expect(phone.settings()).toMatchObject({ theme: FAILING_THEME, restTimerEnabled: false });
    expect(queuedCommands(phone.local)).toEqual([
      [refused, SERVER_REFUSAL.InvalidPayload],
      [waiting, null],
    ]);
    expect(await logOf(db, TEST_ID.User)).toEqual(
      [
        { command_id: night, refusal_reason: null },
        { command_id: refused, refusal_reason: SERVER_REFUSAL.InvalidPayload },
      ].sort((a, b) => a.command_id.localeCompare(b.command_id)),
    );
  });

  it('sent again after a commit whose answer was lost, changes nothing', async () => {
    // One clientTs for every edit: the resend keeps the dispatch order of a tie too.
    const phone = createPhone(db, fixedClock());
    edit(phone, { theme: 'night' });
    edit(phone, { weightUnit: 'lb' });
    edit(phone, { restTimerEnabled: false });
    loseFirstBatchAnswer(phone);
    expect(await phone.runtime.syncOnce()).toMatchObject({ cls: SYNC_CLASS.Network });
    const committed = await settingsRow(db, TEST_ID.User);
    const logged = await logOf(db, TEST_ID.User);
    expect(countOutbox(phone.local).pending).toBe(3);
    expect(await phone.runtime.syncOnce()).toEqual({ done: true });
    // The same commands under the same ids, in smaller batches after a send with no answer.
    const [first, ...again] = phone.server.calls.filter((call) => call.rpc === APPLY);
    expect(again.flatMap((call) => call.args.commands as SentCommand[])).toEqual(
      first?.args.commands,
    );
    // The server knew every command of the resend, and none of the first batch.
    const [answered, ...repeated] = outcomesOf(phone);
    expect(answered?.map((outcome) => outcome.duplicate)).toEqual([false, false, false]);
    expect(repeated.flat().map((outcome) => outcome.duplicate)).toEqual([true, true, true]);
    expect(await settingsRow(db, TEST_ID.User)).toEqual(committed);
    expect(await logOf(db, TEST_ID.User)).toEqual(logged);
    expect(await differences(db, phone)).toEqual([]);
    expect(countOutbox(phone.local)).toEqual({ pending: 0, refused: 0 });
  });

  it('marks a refusal whose answer was lost, when the server repeats it from its log', async () => {
    await injectFailure(db);
    await failWith(db, '22023');
    const phone = createPhone(db, clockOf(TEST_NOW, testIsoAt(1), testIsoAt(2), testIsoAt(3)));
    edit(phone, { theme: 'night' });
    const refused = edit(phone, { theme: FAILING_THEME });
    const waiting = edit(phone, { restTimerEnabled: false });
    loseFirstBatchAnswer(phone);
    expect(await phone.runtime.syncOnce()).toMatchObject({ cls: SYNC_CLASS.Network });
    const committed = await settingsRow(db, TEST_ID.User);
    const logged = await logOf(db, TEST_ID.User);
    expect(countOutbox(phone.local)).toEqual({ pending: 3, refused: 0 });
    // The refusal stands even if the write would go through now: it is read from the log.
    await failWith(db, '');
    expect(await phone.runtime.syncOnce()).toMatchObject({ cls: SYNC_CLASS.RuleRefusal });
    const [, ...repeated] = outcomesOf(phone);
    expect(repeated.flat().map((outcome) => outcome.duplicate)).toEqual([true, true]);
    expect(queuedCommands(phone.local)).toEqual([
      [refused, SERVER_REFUSAL.InvalidPayload],
      [waiting, null],
    ]);
    expect(await settingsRow(db, TEST_ID.User)).toEqual(committed);
    expect(await logOf(db, TEST_ID.User)).toEqual(logged);
  });

  it('settles the single early refusal of a command too large to read', async () => {
    const phone = createPhone(db, fixedClock());
    const valid = edit(phone, { theme: 'night' });
    // No command of the vocabulary is this big: the stored envelope carries padding.
    const oversize = makeCommand(
      COMMAND_KIND.UpdateSettings,
      { theme: 'clay', padding: 'x'.repeat(70_000) } as never,
      { commandId: testUuid(7_777), clientTs: testIsoAt(1) },
    );
    enqueueCommand(phone.local, toSentCommand(oversize, []));
    expect(await phone.runtime.syncOnce()).toEqual({
      done: false,
      cls: SYNC_CLASS.RuleRefusal,
      stop: SYNC_STOP.Held,
    });
    // The oversize one is marked refused; the valid one waits behind it, unapplied.
    expect(queuedCommands(phone.local)).toEqual([
      [valid, null],
      [oversize.commandId, SERVER_REFUSAL.InvalidPayload],
    ]);
    expect(await settingsRow(db, TEST_ID.User)).toMatchObject({ theme: DEFAULT_SETTINGS.theme });
    await phone.runtime.syncOnce();
    expect(phone.server.calls.filter((call) => call.rpc === APPLY)).toHaveLength(1);
  });

  it('keeps the approved limit of a clock moved back: the server keeps the later time', async () => {
    // Known limitation of the plan ("the phone clock jumped back"): two edits of one field, the
    // later one stamped earlier, are applied in time order on the server; the phone shows the
    // later edit. The answer is still a valid one, and every other field converges.
    const phone = createPhone(db, clockOf(TEST_NOW, testIsoAt(10), testIsoAt(5)));
    edit(phone, { theme: 'night' });
    edit(phone, { theme: 'clay' });
    expect(await phone.runtime.syncOnce()).toEqual({ done: true });
    expect(phone.settings()).toMatchObject({ theme: 'clay' });
    expect(await settingsRow(db, TEST_ID.User)).toMatchObject({ theme: 'night' });
    expect(await differences(db, phone)).toEqual(['theme']);
  });
});
