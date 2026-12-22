import { COMMAND_KIND, REGISTRATION_REFUSED_SQLSTATE, toSentCommand } from '@tally/shared/commands';
import {
  appliedAnswer,
  appliedOutcome,
  makeCommand,
  makeSettings,
  refusedOutcome,
  TEST_ID,
  TEST_NOW,
  testIsoAt,
  testUuid,
} from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import type { LocalDb } from '../db/local-db';
import { countOutbox, enqueueCommand } from '../db/outbox';
import { OUTBOX_COLUMN, OUTBOX_TABLE } from '../db/schema/local';
import { readSyncMeta, SYNC_META_KEY, SYNC_META_TABLE, writeSyncMeta } from '../db/sync-meta';
import { failingDb } from '../db/testing/failing-db';
import { queuedCommands } from '../db/testing/queued-commands';
import { snapshotLocalDb } from '../db/testing/snapshot';
import { refreshPending } from '../store/store-writes';
import { createHarness, openSettingsDb, settingsInput } from '../store/testing/harness';
import {
  OUTBOX_BATCH_BODY_BYTES,
  OUTBOX_BATCH_SIZE,
  REQUEST_TIMEOUT_MS,
  STUCK_HEAD_REPORT_AFTER,
} from './constants';
import { CLIENT_RPC } from './client-rpc.generated';
import { SYNC_CLASS, SYNC_STOP } from './outcome-class';
import { writeRegistrationSeed } from './registration';
import { SYNC_ERROR_KIND } from './report-sync-error';
import { createSync } from './sync-pass';
import {
  controlledFetch,
  errorResponse,
  jsonResponse,
  memoryStorage,
  persistedSession,
  type RecordedRequest,
  testServerClient,
} from './testing/controlled-server';
import { manualTimers, settle } from './testing/manual-timers';
import { commandsOf, sentIds } from './testing/recorded-batches';

// One sync pass (sync-pass.ts) through the real supabase-js client, over a phone database the
// production dispatch fills. The server is a controlled fetch answering in the server's wire
// forms (the shared outcome fixtures; malformed ones spelled here); the SQL itself answers in supabase/tests/phone-*.test.ts.

const APPLY = CLIENT_RPC.ApplyCommands.name;
const REGISTER = CLIENT_RPC.RegisterDevice.name;

/** Answers every command applied: the server's answer to a batch it applies whole. */
const allApplied = (request: RecordedRequest): Response =>
  jsonResponse(200, appliedAnswer(commandsOf(request)));

type ApplyAnswer = (request: RecordedRequest, call: number) => Response | Promise<Response>;

/** The first `applied` commands applied, and the next refused for `reason`. */
const refusedAfter =
  (applied: number, reason: Parameters<typeof refusedOutcome>[2]): ApplyAnswer =>
  (request) => {
    const sent = commandsOf(request);
    return jsonResponse(200, {
      results: [
        ...appliedAnswer(sent.slice(0, applied)).results,
        refusedOutcome(applied, sent[applied]?.commandId ?? '', reason),
      ],
    });
  };
const notRegisteredAt = (applied: number) => refusedAfter(applied, 'device_not_registered');

type Setup = {
  readonly commands?: number;
  readonly registered?: boolean;
  /** Whether the pass itself binds the phone to its account. */
  readonly bindsNow?: boolean;
  readonly seed?: boolean;
  readonly session?: object | null;
  readonly register?: () => Response;
  readonly apply?: ApplyAnswer;
  /** Whether the app is in the foreground, asked before each request. */
  readonly isActive?: () => boolean;
};

const SEED = { ...makeSettings(), clientTs: TEST_NOW, updatedAt: TEST_NOW };

const setup = (options: Setup = {}) => {
  const db = failingDb(openSettingsDb());
  const h = createHarness(db);
  for (let n = 0; n < (options.commands ?? 0); n += 1) {
    h.dispatch(settingsInput({ restTimerEnabled: n % 2 === 0 }));
  }
  if (options.registered ?? true) {
    writeSyncMeta(h.db, SYNC_META_KEY.RegisteredUserId, TEST_ID.User);
  }
  if (options.seed ?? false) writeRegistrationSeed(h.db, SEED);
  const storage = memoryStorage();
  storage.setSession(
    options.session === undefined ? persistedSession(TEST_ID.User) : options.session,
  );
  let applyCalls = 0;
  const server = controlledFetch((request) => {
    if (request.rpc === REGISTER)
      return (options.register ?? (() => jsonResponse(200, { open: true })))();
    applyCalls += 1;
    return (options.apply ?? allApplied)(request, applyCalls);
  });
  const timers = manualTimers();
  const client = testServerClient(storage, server.fetch, timers);
  const reported: string[] = [];
  const sync = () =>
    createSync({
      db: h.db,
      ensureBound: () =>
        Promise.resolve({ ok: true, userId: TEST_ID.User, isNew: options.bindsNow ?? false }),
      call: { client, timers, isActive: options.isActive ?? (() => true) },
      deviceId: TEST_ID.Device,
      report: (kind) => reported.push(kind),
      onOutboxChanged: () => {
        refreshPending(h.store, db);
      },
    });
  return { h, db, storage, timers, server, reported, sync };
};

const pendingIds = (db: LocalDb) => queuedCommands(db).map(([id]) => id);

describe('registration in a pass', () => {
  it('seeds a first registration with the stored first row, records it, then sends', async () => {
    const { h, server, sync } = setup({ commands: 2, registered: false, seed: true });
    expect(await sync().syncOnce()).toEqual({ done: true });
    const [registration, send] = server.rpcRequests();
    expect(registration).toMatchObject({
      rpc: REGISTER,
      args: { device_id: TEST_ID.Device, settings: SEED },
    });
    expect(send?.rpc).toBe(APPLY);
    expect(readSyncMeta(h.db, SYNC_META_KEY.RegisteredUserId)).toBe(TEST_ID.User);
    expect(readSyncMeta(h.db, SYNC_META_KEY.FirstSettingsRow)).toBeNull();
    expect(countOutbox(h.db)).toEqual({ pending: 0, refused: 0 });
  });

  it('makes no registration call for a registered phone', async () => {
    const { server, sync } = setup({ commands: 1 });
    await sync().syncOnce();
    expect(server.rpcRequests().map((r) => r.rpc)).toEqual([APPLY]);
  });

  it('holds a first registration without its seed, before any call, reported once', async () => {
    const { h, server, reported, sync } = setup({ commands: 1, registered: false });
    const before = snapshotLocalDb(h.db);
    const pass = sync();
    for (let i = 0; i < 2; i += 1) {
      expect(await pass.syncOnce()).toEqual({
        done: false,
        cls: SYNC_CLASS.RegistrationRefused,
        stop: SYNC_STOP.Held,
      });
    }
    expect(server.rpcRequests()).toEqual([]);
    expect(snapshotLocalDb(h.db)).toEqual(before);
    expect(reported).toEqual([SYNC_ERROR_KIND.Registration]);
  });

  it.each([
    ['not the open phone', () => jsonResponse(200, { open: false }), SYNC_CLASS.NotOpen],
    [
      'refused arguments',
      () => errorResponse(400, REGISTRATION_REFUSED_SQLSTATE),
      SYNC_CLASS.RegistrationRefused,
    ],
  ])('holds on %s: nothing sent, nothing on the phone changed', async (_, register, cls) => {
    const { h, server, reported, sync } = setup({
      commands: 1,
      registered: false,
      seed: true,
      register,
    });
    const before = snapshotLocalDb(h.db);
    const pass = sync();
    await pass.syncOnce();
    expect(await pass.syncOnce()).toEqual({ done: false, cls, stop: SYNC_STOP.Held });
    expect(server.rpcRequests().map((r) => r.rpc)).toEqual([REGISTER, REGISTER]);
    expect(snapshotLocalDb(h.db)).toEqual(before);
    expect(reported).toHaveLength(1);
  });

  it('tries a registration again after another data error of the server', async () => {
    const { h, server, reported, sync } = setup({
      commands: 1,
      registered: false,
      seed: true,
      register: () => errorResponse(400, '22003'),
    });
    const before = snapshotLocalDb(h.db);
    expect(await sync().syncOnce()).toEqual({
      done: false,
      cls: SYNC_CLASS.Retry,
      stop: SYNC_STOP.Backoff,
    });
    expect(server.rpcRequests().map((r) => r.rpc)).toEqual([REGISTER]);
    expect(snapshotLocalDb(h.db)).toEqual(before);
    expect(reported).toEqual([SYNC_ERROR_KIND.Send]);
  });
});

describe('sending in a pass', () => {
  it('sends in batches of OUTBOX_BATCH_SIZE in dispatch order, each with its row changes', async () => {
    const { h, server, sync } = setup({ commands: OUTBOX_BATCH_SIZE + 10 });
    const queued = pendingIds(h.db);
    expect(await sync().syncOnce()).toEqual({ done: true });
    const sends = server.rpcRequests();
    expect(sends.map((r) => commandsOf(r).length)).toEqual([OUTBOX_BATCH_SIZE, 10]);
    expect(sentIds(sends)).toEqual(queued);
    // Each command carries the change its patch makes to the user's settings row, at its time.
    sends.flatMap(commandsOf).forEach((command, n) => {
      expect(command.changes).toEqual([
        {
          table: 'user_settings',
          op: 'update',
          id: TEST_ID.User,
          patch: { restTimerEnabled: n % 2 === 0 },
          clientTs: command.clientTs,
        },
      ]);
    });
  });

  /** Nine envelopes of 60 KB and a little: four fit in 256 KiB, a fifth does not. */
  const enqueueBig = (db: LocalDb) => {
    // No command of the vocabulary is this big yet: the stored envelope carries padding, of
    // characters of every UTF-8 width (10 bytes in 5 UTF-16 units).
    const padding = 'aж€💪'.repeat(6_000);
    for (let n = 0; n < 9; n += 1) {
      const command = makeCommand(
        COMMAND_KIND.UpdateSettings,
        { restTimerEnabled: false, padding } as never,
        { commandId: testUuid(8000 + n), clientTs: testIsoAt(n) },
      );
      enqueueCommand(db, toSentCommand(command, []));
    }
  };

  it('cuts a batch by its UTF-8 body bytes', async () => {
    const { h, server, sync } = setup();
    enqueueBig(h.db);
    await sync().syncOnce();
    const sends = server.rpcRequests();
    const sizes = sends.map((r) => new TextEncoder().encode(JSON.stringify(r.args)).length);
    for (const size of sizes) expect(size).toBeLessThanOrEqual(OUTBOX_BATCH_BODY_BYTES);
    expect(sends.map((r) => commandsOf(r).length)).toEqual([4, 4, 1]);
    expect(countOutbox(h.db).pending).toBe(0);
  });

  it('halves what was sent, not what could have been, when bytes cut the batch', async () => {
    const { h, server, sync } = setup({
      apply: (request, call) => (call === 1 ? errorResponse(413, '') : allApplied(request)),
    });
    enqueueBig(h.db);
    const pass = sync();
    expect(await pass.syncOnce()).toMatchObject({ cls: SYNC_CLASS.Retry });
    expect(await pass.syncOnce()).toEqual({ done: true });
    expect(server.rpcRequests().map((r) => commandsOf(r).length)).toEqual([4, 2, 4, 3]);
  });

  const FULL = OUTBOX_BATCH_SIZE;
  const HALF = FULL / 2;
  /** An answer the shared rules refuse: one outcome for a longer batch. */
  const shortAnswer = (request: RecordedRequest) =>
    jsonResponse(200, appliedAnswer(commandsOf(request).slice(0, 1)));

  it.each([
    ['a server error', () => errorResponse(500, 'XX000')],
    ['a request too large', () => errorResponse(413, '')],
    ['a gateway’s own 413', () => jsonResponse(413, { code: 413, message: 'too large' })],
    ['a server error with a null body', () => jsonResponse(503, 'null')],
  ])('%s in the middle halves the batch; delivered ones double it back', async (_, failed) => {
    const { h, server, sync } = setup({
      commands: 3 * FULL,
      apply: (request, call) => (call === 2 ? failed() : allApplied(request)),
    });
    const queued = pendingIds(h.db);
    const pass = sync();
    expect(await pass.syncOnce()).toEqual({
      done: false,
      cls: SYNC_CLASS.Retry,
      stop: SYNC_STOP.Backoff,
    });
    expect(await pass.syncOnce()).toEqual({ done: true });
    // One delivered, one failed, then half of it, and a full one again after that delivery.
    expect(server.rpcRequests().map((r) => commandsOf(r).length)).toEqual([
      FULL,
      FULL,
      HALF,
      FULL,
      HALF,
    ]);
    const delivered = server.rpcRequests().filter((_request, index) => index !== 1);
    expect(sentIds(delivered)).toEqual(queued);
  });

  it('an answer the rules refuse is no delivery: the batch stays halved', async () => {
    const { server, sync } = setup({
      commands: 2 * FULL + 10,
      apply: (request, call) =>
        call === 1
          ? errorResponse(500, 'XX000')
          : call === 2
            ? shortAnswer(request)
            : allApplied(request),
    });
    const pass = sync();
    await pass.syncOnce();
    expect(await pass.syncOnce()).toMatchObject({ cls: SYNC_CLASS.Malformed });
    expect(await pass.syncOnce()).toEqual({ done: true });
    expect(server.rpcRequests().map((r) => commandsOf(r).length)).toEqual([
      FULL,
      HALF,
      HALF,
      FULL,
      HALF + 10,
    ]);
  });
});

describe('each class leaves the phone as it was', () => {
  const answered = (results: unknown[]) => () => jsonResponse(200, { results });

  it('a rule refusal: the prefix leaves, the refused one is marked, the rest waits', async () => {
    const { h, server, reported, sync } = setup({
      commands: 3,
      apply: (request) => {
        const [first, second] = commandsOf(request);
        return jsonResponse(200, {
          results: [
            appliedOutcome(0, first?.commandId ?? ''),
            refusedOutcome(1, second?.commandId ?? '', 'invalid_payload'),
          ],
        });
      },
    });
    const before = snapshotLocalDb(h.db);
    const [first, second, third] = pendingIds(h.db);
    expect(await sync().syncOnce()).toMatchObject({ cls: SYNC_CLASS.RuleRefusal });
    expect(queuedCommands(h.db)).toEqual([
      [second, 'invalid_payload'],
      [third, null],
    ]);
    const after = snapshotLocalDb(h.db);
    // Nothing else changed: the first row left, and the second got its reason.
    expect(after).toEqual({
      ...before,
      [OUTBOX_TABLE]: before[OUTBOX_TABLE]?.filter(
        (row) => row[OUTBOX_COLUMN.commandId] !== first,
      ).map((row) =>
        row[OUTBOX_COLUMN.commandId] === second
          ? { ...row, [OUTBOX_COLUMN.refusalReason]: 'invalid_payload' }
          : row,
      ),
    });
    // Another trigger, and a fresh pass as after a restart: nothing more is sent.
    expect(await sync().syncOnce()).toEqual({
      done: false,
      cls: SYNC_CLASS.RuleRefusal,
      stop: SYNC_STOP.Held,
    });
    expect(server.rpcRequests()).toHaveLength(1);
    expect(snapshotLocalDb(h.db)).toEqual(after);
    expect(reported).toEqual([SYNC_ERROR_KIND.Refused]);
  });

  it('device_not_registered once: registers again without a seed, then resends from it', async () => {
    const { h, server, sync } = setup({
      commands: 2,
      apply: (request, call) =>
        call === 1 ? notRegisteredAt(0)(request, call) : allApplied(request),
    });
    const queued = pendingIds(h.db);
    expect(await sync().syncOnce()).toEqual({ done: true });
    const requests = server.rpcRequests();
    expect(requests.map((r) => r.rpc)).toEqual([APPLY, REGISTER, APPLY]);
    expect(requests[1]?.args).toEqual({ device_id: TEST_ID.Device, settings: null });
    expect(sentIds(requests.slice(2))).toEqual(queued);
    expect(readSyncMeta(h.db, SYNC_META_KEY.RegisteredUserId)).toBe(TEST_ID.User);
    expect(readSyncMeta(h.db, SYNC_META_KEY.ReregisterNeeded)).toBeNull();
  });

  it('device_not_registered twice for one head: a rule refusal', async () => {
    const { h, server, sync } = setup({ commands: 2, apply: notRegisteredAt(0) });
    const [head] = pendingIds(h.db);
    const before = snapshotLocalDb(h.db);
    expect(await sync().syncOnce()).toMatchObject({ cls: SYNC_CLASS.RuleRefusal });
    expect(server.rpcRequests().map((r) => r.rpc)).toEqual([APPLY, REGISTER, APPLY]);
    // Nothing else changed, the registration made again included: the head got its reason.
    expect(snapshotLocalDb(h.db)).toEqual({
      ...before,
      [OUTBOX_TABLE]: before[OUTBOX_TABLE]?.map((row) =>
        row[OUTBOX_COLUMN.commandId] === head
          ? { ...row, [OUTBOX_COLUMN.refusalReason]: 'device_not_registered' }
          : row,
      ),
    });
  });

  it('a re-registration that failed is asked for again by the next pass, then the queue goes', async () => {
    let registrations = 0;
    const { h, server, sync } = setup({
      commands: 2,
      register: () => {
        registrations += 1;
        return registrations === 1
          ? errorResponse(500, 'XX000')
          : jsonResponse(200, { open: true });
      },
      apply: (request, call) =>
        call === 1 ? notRegisteredAt(0)(request, call) : allApplied(request),
    });
    const queued = pendingIds(h.db);
    expect(await sync().syncOnce()).toMatchObject({ cls: SYNC_CLASS.Retry });
    expect(pendingIds(h.db)).toEqual(queued);
    // A new process: only what the phone stored says that the registration is still to be made.
    expect(await sync().syncOnce()).toEqual({ done: true });
    const requests = server.rpcRequests();
    expect(requests.map((r) => r.rpc)).toEqual([APPLY, REGISTER, REGISTER, APPLY]);
    expect(requests[2]?.args).toEqual({ device_id: TEST_ID.Device, settings: null });
    expect(sentIds(requests.slice(3))).toEqual(queued);
  });

  it.each([
    [
      'apply_failed',
      (r: RecordedRequest) =>
        answered([refusedOutcome(0, commandsOf(r)[0]?.commandId ?? '', 'apply_failed')])(),
      SYNC_CLASS.Retry,
      SYNC_STOP.Backoff,
    ],
    [
      'an answer the rules refuse',
      () => answered([appliedOutcome(0, testUuid(999))])(),
      SYNC_CLASS.Malformed,
      SYNC_STOP.Backoff,
    ],
    [
      'an unreadable body',
      () => jsonResponse(200, '{not json'),
      SYNC_CLASS.Malformed,
      SYNC_STOP.Backoff,
    ],
    [
      'no answer',
      () => Promise.reject(new TypeError('fetch failed')),
      SYNC_CLASS.Network,
      SYNC_STOP.Backoff,
    ],
    [
      'a refused credential',
      () => errorResponse(401, 'PGRST303'),
      SYNC_CLASS.CredentialRejected,
      SYNC_STOP.Held,
    ],
    [
      'another error status',
      () => errorResponse(409, '40001'),
      SYNC_CLASS.Retry,
      SYNC_STOP.Backoff,
    ],
  ] as const)('%s', async (_, apply, cls, stop) => {
    const { h, sync } = setup({ commands: 2, apply });
    const before = snapshotLocalDb(h.db);
    expect(await sync().syncOnce()).toEqual({ done: false, cls, stop });
    expect(snapshotLocalDb(h.db)).toEqual(before);
  });

  it.each([
    ['PostgREST’s form', () => errorResponse(413, '')],
    ['a gateway’s form', () => jsonResponse(413, { code: 413, message: 'too large' })],
  ])('413 on one command, in %s: held, not repeated', async (_, apply) => {
    const { h, sync } = setup({ commands: 1, apply });
    const before = snapshotLocalDb(h.db);
    expect(await sync().syncOnce()).toMatchObject({
      cls: SYNC_CLASS.TooLarge,
      stop: SYNC_STOP.Held,
    });
    expect(snapshotLocalDb(h.db)).toEqual(before);
  });

  it('no session of the stored user: held, nothing sent, nothing changed', async () => {
    const { h, server, sync } = setup({ commands: 1, session: null });
    const before = snapshotLocalDb(h.db);
    expect(await sync().syncOnce()).toEqual({
      done: false,
      cls: SYNC_CLASS.AuthLost,
      stop: SYNC_STOP.Held,
    });
    expect(server.rpcRequests()).toEqual([]);
    expect(snapshotLocalDb(h.db)).toEqual(before);
  });

  it.each([
    ['an unreadable id', OUTBOX_COLUMN.commandId, 'not-a-uuid'],
    ['another id', OUTBOX_COLUMN.commandId, testUuid(4242)],
    ['an unknown kind', OUTBOX_COLUMN.kind, 'NotAKind'],
    ['an unreadable clientTs', OUTBOX_COLUMN.clientTs, 'yesterday'],
    ['another clientTs', OUTBOX_COLUMN.clientTs, TEST_NOW],
    ['an envelope that is not JSON', OUTBOX_COLUMN.envelope, '{'],
    ['an envelope that is not a command', OUTBOX_COLUMN.envelope, '{}'],
  ])('a row with %s: held as local corruption, reported once, nothing sent', async (...row) => {
    const [, column, value] = row;
    const { h, server, reported, sync } = setup({ commands: 2 });
    const [first] = pendingIds(h.db);
    h.db.run(`UPDATE ${OUTBOX_TABLE} SET ${column} = ? WHERE ${OUTBOX_COLUMN.commandId} = ?`, [
      value,
      String(first),
    ]);
    const before = snapshotLocalDb(h.db);
    const pass = sync();
    for (let i = 0; i < 2; i += 1) {
      expect(await pass.syncOnce()).toEqual({
        done: false,
        cls: SYNC_CLASS.LocalCorrupt,
        stop: SYNC_STOP.Held,
      });
    }
    expect(server.rpcRequests()).toEqual([]);
    expect(snapshotLocalDb(h.db)).toEqual(before);
    expect(reported).toEqual([SYNC_ERROR_KIND.Local]);
  });
});

describe('a write that fails inside a transaction of the sync', () => {
  /** Applies the first command and refuses the second as a rule. */
  const refusedAt1 = (request: RecordedRequest) =>
    jsonResponse(200, {
      results: [
        appliedOutcome(0, commandsOf(request)[0]?.commandId ?? ''),
        refusedOutcome(1, commandsOf(request)[1]?.commandId ?? '', 'invalid_payload'),
      ],
    });

  it.each([
    [
      'the settlement of a refusal',
      { commands: 3, apply: refusedAt1 },
      `UPDATE ${OUTBOX_TABLE}`,
      [APPLY],
    ],
    [
      'the settlement that asks for a new registration',
      { commands: 3, apply: notRegisteredAt(1) },
      `INSERT INTO ${SYNC_META_TABLE}`,
      [APPLY],
    ],
    [
      'the record of a first registration',
      { commands: 1, registered: false, seed: true },
      `DELETE FROM ${SYNC_META_TABLE}`,
      [REGISTER],
    ],
  ])('%s: the phone is as before, and the next pass asks again', async (...scenario) => {
    const [, options, statement, asked] = scenario;
    const { db, server, sync } = setup(options);
    const before = snapshotLocalDb(db);
    db.failOnce(statement);
    expect(await sync().syncOnce()).toMatchObject({ cls: SYNC_CLASS.LocalFailure });
    expect(server.rpcRequests().map((r) => r.rpc)).toEqual(asked);
    expect(snapshotLocalDb(db)).toEqual(before);
    await sync().syncOnce();
    const again = server.rpcRequests().slice(asked.length, 2 * asked.length);
    expect(again).toEqual(server.rpcRequests().slice(0, asked.length));
    expect(snapshotLocalDb(db)).not.toEqual(before);
  });
});

describe('a reading of the counts that fails right after an answer was settled', () => {
  type FailingDb = { failOnce: (text: string) => void };
  /** The next statement that reads the outbox's counts (countOutbox) fails. */
  const failNextCount = (db: FailingDb): void => {
    db.failOnce('COUNT(*)');
  };
  /** Answers as `answer` says, the store's next reading of the counts failing. */
  const thenFailCount = (db: FailingDb, answer: Response) => {
    failNextCount(db);
    return answer;
  };

  it('the queue emptied: the next pass shows it empty', async () => {
    const { h, db, server, reported, sync } = setup({
      commands: 2,
      apply: (request) => thenFailCount(db, allApplied(request)),
    });
    const pass = sync();
    expect(await pass.syncOnce()).toMatchObject({ cls: SYNC_CLASS.LocalFailure });
    expect(countOutbox(db)).toEqual({ pending: 0, refused: 0 });
    expect(h.store.getState().sync).toMatchObject({ pending: 2, refused: 0 });
    expect(await pass.syncOnce()).toEqual({ done: true });
    expect(h.store.getState().sync).toMatchObject({ pending: 0, refused: 0 });
    expect(server.rpcRequests()).toHaveLength(1);
    expect(reported).toEqual([SYNC_ERROR_KIND.Local]);
    // That incident is over: the next one is reported anew.
    failNextCount(db);
    await pass.syncOnce();
    expect(reported).toEqual([SYNC_ERROR_KIND.Local, SYNC_ERROR_KIND.Local]);
  });

  it('a command refused: reported all the same, and the next pass shows it', async () => {
    const { h, db, server, reported, sync } = setup({
      commands: 2,
      apply: (request) =>
        thenFailCount(
          db,
          jsonResponse(200, {
            results: [
              refusedOutcome(0, commandsOf(request)[0]?.commandId ?? '', 'invalid_payload'),
            ],
          }),
        ),
    });
    const pass = sync();
    expect(await pass.syncOnce()).toMatchObject({ cls: SYNC_CLASS.LocalFailure });
    expect(await pass.syncOnce()).toMatchObject({ cls: SYNC_CLASS.RuleRefusal });
    expect(h.store.getState().sync).toMatchObject({ pending: 1, refused: 1 });
    expect(server.rpcRequests()).toHaveLength(1);
    expect(reported).toEqual([SYNC_ERROR_KIND.Refused, SYNC_ERROR_KIND.Local]);
  });

  it('a part of the queue sent: the next pass shows it, though the lost session holds it', async () => {
    const { h, db, storage, server, sync } = setup({
      commands: 3,
      apply: (request) => {
        const [first, second] = commandsOf(request);
        return thenFailCount(
          db,
          jsonResponse(200, {
            results: [
              appliedOutcome(0, first?.commandId ?? ''),
              refusedOutcome(1, second?.commandId ?? '', 'apply_failed'),
            ],
          }),
        );
      },
    });
    const pass = sync();
    expect(await pass.syncOnce()).toMatchObject({ cls: SYNC_CLASS.LocalFailure });
    expect(h.store.getState().sync).toMatchObject({ pending: 3 });
    storage.setSession(null);
    expect(await pass.syncOnce()).toMatchObject({ cls: SYNC_CLASS.AuthLost });
    expect(h.store.getState().sync).toMatchObject({ pending: 2, refused: 0 });
    expect(server.rpcRequests()).toHaveLength(1);
  });
});

describe('an app that leaves the foreground during a pass', () => {
  const PAUSED = { done: false, cls: SYNC_CLASS.Inactive, stop: SYNC_STOP.Paused };

  it('between two batches: the second is not sent, nothing is reported', async () => {
    let active = true;
    const { h, server, reported, sync } = setup({
      commands: OUTBOX_BATCH_SIZE + 10,
      apply: (request) => {
        active = false;
        return allApplied(request);
      },
      isActive: () => active,
    });
    const pass = sync();
    // More pauses in a row than a stuck head is given: they are no failures of the head.
    for (let i = 0; i <= STUCK_HEAD_REPORT_AFTER; i += 1) {
      expect(await pass.syncOnce()).toEqual(PAUSED);
    }
    expect(server.rpcRequests()).toHaveLength(1);
    expect(countOutbox(h.db)).toEqual({ pending: 10, refused: 0 });
    expect(reported).toEqual([]);
    active = true;
    await pass.syncOnce();
    // The batch did not shrink either.
    expect(server.rpcRequests().map((r) => commandsOf(r).length)).toEqual([OUTBOX_BATCH_SIZE, 10]);
  });

  it('before the registration: no call, the phone as before', async () => {
    const { h, server, reported, sync } = setup({
      commands: 1,
      registered: false,
      seed: true,
      isActive: () => false,
    });
    const before = snapshotLocalDb(h.db);
    expect(await sync().syncOnce()).toEqual(PAUSED);
    expect(server.rpcRequests()).toEqual([]);
    expect(snapshotLocalDb(h.db)).toEqual(before);
    expect(reported).toEqual([]);
  });
});

describe('what a pass got done before it failed, which starts the backoff over', () => {
  const failing: ApplyAnswer = () => errorResponse(500, 'XX000');

  it.each<[string, Setup, number]>([
    ['the binding', { bindsNow: true, apply: failing }, 1],
    ['a registration', { registered: false, seed: true, apply: failing }, 1],
    ['the applied part of a batch', { apply: refusedAfter(1, 'apply_failed') }, 1],
    ['nothing: the batch failed', { apply: failing }, 0],
    ['nothing: its first command failed', { apply: refusedAfter(0, 'apply_failed') }, 0],
  ])('%s', async (_, options, expected) => {
    const { sync } = setup({ commands: 2, ...options });
    let progress = 0;
    const result = await sync().syncOnce(() => {
      progress += 1;
    });
    expect(result).toEqual({ done: false, cls: SYNC_CLASS.Retry, stop: SYNC_STOP.Backoff });
    expect(progress).toBe(expected);
  });
});

describe('reports', () => {
  it('a head that keeps failing, whatever the failure, is reported once as stuck', async () => {
    let online = false;
    const failures = [
      () => Promise.reject(new TypeError('offline')),
      () => errorResponse(500, 'XX000'),
      (r: RecordedRequest) =>
        jsonResponse(200, {
          results: [refusedOutcome(0, commandsOf(r)[0]?.commandId ?? '', 'apply_failed')],
        }),
    ];
    const { reported, sync } = setup({
      commands: 1,
      apply: (request, call) =>
        online
          ? allApplied(request)
          : (failures[call % failures.length]?.(request) ?? errorResponse(500, '')),
    });
    const pass = sync();
    for (let i = 1; i <= STUCK_HEAD_REPORT_AFTER + 2; i += 1) {
      await pass.syncOnce();
      expect(reported).toEqual(i < STUCK_HEAD_REPORT_AFTER ? [] : [SYNC_ERROR_KIND.StuckHead]);
    }
    online = true;
    expect(await pass.syncOnce()).toEqual({ done: true });
    expect(reported).toEqual([SYNC_ERROR_KIND.StuckHead]);
  });

  it('a malformed answer is reported at once, once, and again after a recovery', async () => {
    let broken = true;
    const { h, reported, sync } = setup({
      commands: 2,
      apply: (request) => (broken ? jsonResponse(200, { results: [] }) : allApplied(request)),
    });
    const pass = sync();
    await pass.syncOnce();
    await pass.syncOnce();
    expect(reported).toEqual([SYNC_ERROR_KIND.MalformedAnswer]);
    broken = false;
    expect(await pass.syncOnce()).toEqual({ done: true });
    broken = true;
    h.dispatch(settingsInput({ theme: 'night' }));
    await pass.syncOnce();
    expect(reported).toEqual([SYNC_ERROR_KIND.MalformedAnswer, SYNC_ERROR_KIND.MalformedAnswer]);
  });

  it('a session that could not be read is an incident of its own, never the command’s', async () => {
    let online = false;
    const { h, storage, timers, server, reported, sync } = setup({
      commands: 1,
      apply: (request) => (online ? allApplied(request) : Promise.reject(new TypeError('offline'))),
    });
    const pass = sync();
    const passWithoutSession = async () => {
      const release = storage.holdRead(1);
      const stalled = pass.syncOnce();
      await settle();
      timers.advance(REQUEST_TIMEOUT_MS);
      expect(await stalled).toMatchObject({ cls: SYNC_CLASS.Network });
      release();
      await settle();
    };
    for (let i = 1; i < STUCK_HEAD_REPORT_AFTER; i += 1) await pass.syncOnce();
    await passWithoutSession();
    await passWithoutSession();
    expect(server.rpcRequests()).toHaveLength(STUCK_HEAD_REPORT_AFTER - 1);
    expect(reported).toEqual([SYNC_ERROR_KIND.Send]);
    online = true;
    expect(await pass.syncOnce()).toEqual({ done: true });
    h.dispatch(settingsInput({ theme: 'night' }));
    await passWithoutSession();
    expect(reported).toEqual([SYNC_ERROR_KIND.Send, SYNC_ERROR_KIND.Send]);
  });
});
