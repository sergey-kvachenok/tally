import {
  type ApplyCommandsAnswer,
  type Clock,
  COMMAND_KIND,
  COMMAND_SOURCE,
  SERVER_REFUSAL,
  toSentCommand,
} from '@tally/shared/commands';
import { newSet } from '@tally/shared/exercise';
import { DEFAULT_SETTINGS, TABLE_NAME } from '@tally/shared/model';
import {
  fixedClock,
  makeCommand,
  makeExerciseForm,
  TEST_ID,
  TEST_NOW,
  testIsoAt,
  testUuid,
} from '@tally/shared/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { countOutbox, enqueueCommand } from '../../apps/mobile/src/lib/db/outbox';
import { CLIENT_RPC } from '../../apps/mobile/src/lib/sync/client-rpc.generated';
import { OUTBOX_BATCH_SIZE } from '../../apps/mobile/src/lib/sync/constants';
import { SYNC_CLASS, SYNC_STOP } from '../../apps/mobile/src/lib/sync/outcome-class';
import {
  batchesOf,
  commandsOf,
  sentIds,
} from '../../apps/mobile/src/lib/sync/testing/recorded-batches';
import type { DispatchResult } from '../../apps/mobile/src/lib/store/dispatch-types';
import { settingsInput } from '../../apps/mobile/src/lib/store/testing/harness';
import { queuedCommands } from '../../apps/mobile/src/lib/db/testing/queued-commands';
import { rowsOnPhone, rowsOnServer, syncAll } from './compared-rows';
import { FAILING_THEME, failWith, injectFailure } from './fail-on-marker';
import { type Row, SchemaDb } from './harness';
import {
  createPhone,
  differences,
  edit,
  loseFirstBatchAnswer,
  type Phone,
  startApp,
} from './phone';
import { logOf, settingsRow } from './write-path';

// Acceptance 2v: the phone's queue, sent by the phone's own code, ends on the server in the
// phone's rows, and a replay changes nothing (.claude/rules/state-model.md, "Convergence and
// idempotency are proved once"). The phone is the production runtime; the server is the replayed
// migrations behind the Data API stand-in (phone.ts, postgrest-stand-in.ts). The expected rows
// are spelled from the edits made, never computed by the code under test.

const APPLY = CLIENT_RPC.ApplyCommands.name;
const REGISTER = CLIENT_RPC.RegisterDevice.name;

/** The outcomes the server gave in each answer to a batch, in order. */
const outcomesOf = (phone: Phone) =>
  batchesOf(phone.server.calls).map((call) => (call.answer as ApplyCommandsAnswer).results);

/** What a dispatch that applied gives. */
const okResult = (result: DispatchResult) => {
  if (!result.ok) throw new Error(`not applied: ${JSON.stringify(result)}`);
  return result;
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
    expect(sentIds(phone.server.calls)).toEqual(dispatched);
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
              [CLIENT_RPC.ApplyCommands.args.commands]: commandsOf(call).map((c) => ({
                ...c,
                changes: [],
              })),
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
    loseFirstBatchAnswer(phone.server);
    expect(await phone.runtime.syncOnce()).toMatchObject({ cls: SYNC_CLASS.Network });
    const committed = await settingsRow(db, TEST_ID.User);
    const logged = await logOf(db, TEST_ID.User);
    expect(countOutbox(phone.local).pending).toBe(3);
    expect(await phone.runtime.syncOnce()).toEqual({ done: true });
    // The same commands under the same ids, in smaller batches after a send with no answer.
    const [first = [], ...again] = batchesOf(phone.server.calls).map(commandsOf);
    expect([first, ...again].map((batch) => batch.length)).toEqual([3, 1, 2]);
    expect(again.flat()).toEqual(first);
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
    loseFirstBatchAnswer(phone.server);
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
    expect(batchesOf(phone.server.calls)).toHaveLength(1);
  });

  describe('with a clock that went back', () => {
    it('ends in the phone’s rows: the later edit wins, and an «Отменить» after it', async () => {
      const phone = createPhone(
        db,
        clockOf(testIsoAt(10), testIsoAt(8), testIsoAt(12), testIsoAt(5), testIsoAt(3)),
      );
      edit(phone, { weightUnit: 'lb' });
      edit(phone, { theme: 'night' });
      edit(phone, { theme: 'clay' });
      const { inverse } = okResult(phone.runtime.dispatch(settingsInput({ distanceUnit: 'mi' })));
      if (inverse === null) throw new Error('no inverse');
      okResult(phone.runtime.dispatch({ ...inverse, source: COMMAND_SOURCE.Ui }));
      expect(await phone.runtime.syncOnce()).toEqual({ done: true });
      expect(await settingsRow(db, TEST_ID.User)).toMatchObject({
        theme: 'clay',
        weight_unit: 'lb',
        distance_unit: 'km',
      });
      expect(await differences(db, phone)).toEqual([]);
      const [batch = []] = batchesOf(phone.server.calls).map(commandsOf);
      // The first is not earlier than the first settings row either.
      expect(batch.map(({ clientTs }) => clientTs)).toEqual([
        testIsoAt(10),
        ...Array<string>(4).fill(testIsoAt(12)),
      ]);
    });

    it('keeps a save after the create it follows: no name and no set of before it', async () => {
      const [FIRST, SECOND] = [testUuid(170), testUuid(171)];
      const phone = createPhone(db, clockOf(TEST_NOW, testIsoAt(10), testIsoAt(5)));
      const form = makeExerciseForm({ sets: [newSet(FIRST), newSet(SECOND)] });
      const source = COMMAND_SOURCE.Ui;
      okResult(
        phone.runtime.dispatch({ kind: COMMAND_KIND.CreateExercise, source, payload: form }),
      );
      const saved = { ...form, name: 'Жим лёжа', sets: [{ ...newSet(SECOND), reps: 8 }] };
      okResult(phone.runtime.dispatch({ kind: COMMAND_KIND.SaveExercise, source, payload: saved }));
      await syncAll(phone);
      const tables = [TABLE_NAME.Exercises, TABLE_NAME.ExerciseSets];
      expect(await rowsOnServer(db, tables)).toMatchObject([
        { name: 'Жим лёжа' },
        { id: SECOND, position: 0, reps: 8 },
      ]);
      expect(await rowsOnServer(db, tables)).toHaveLength(2);
      expect(await rowsOnServer(db, tables)).toEqual(rowsOnPhone(phone, tables));
    });

    it('goes on over a restart, before and after what waited was sent', async () => {
      // The phone ran two years ahead from its first start on, and was corrected.
      const ahead = '2028-01-05T10:00:00.000Z';
      const before = createPhone(db, fixedClock(ahead));
      edit(before, { theme: 'night', weightUnit: 'lb' });
      const phone = startApp({ ...before, clock: fixedClock(testIsoAt(5)) });
      edit(phone, { theme: 'clay' });
      expect(await phone.runtime.syncOnce()).toEqual({ done: true });
      expect(await settingsRow(db, TEST_ID.User)).toMatchObject({
        theme: 'clay',
        weight_unit: 'lb',
      });
      // Nothing waits any more; what the phone issued last is still known.
      const again = startApp({ ...phone, clock: fixedClock(testIsoAt(6)) });
      edit(again, { theme: 'chalk' });
      edit(again, { theme: 'steel' });
      expect(await again.runtime.syncOnce()).toEqual({ done: true });
      expect(await settingsRow(db, TEST_ID.User)).toMatchObject({ theme: 'steel' });
      expect(await differences(db, again)).toEqual([]);
      expect(again.settings()).toMatchObject({ theme: 'steel', clientTs: ahead });
      expect(again.reported).toEqual([]);
    });
  });
});
