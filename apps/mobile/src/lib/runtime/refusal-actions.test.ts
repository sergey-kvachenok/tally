import { REFUSAL_REASON } from '@tally/shared/commands';
import { formatMessage } from '@tally/shared/i18n';
import {
  CATALOG_TABLE,
  LOCALE,
  snakeOf,
  TABLE_NAME,
  UNDO_WINDOW_MS,
  type UserSettings,
} from '@tally/shared/model';
import {
  appliedAnswer,
  makeSettings,
  refusedOutcome,
  TEST_ID,
  TEST_NOW,
  testIsoAt,
  testUuid,
  makeCatalog,
  SQUAT,
} from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { markOutboxRefused } from '../db/outbox';
import { OUTBOX_COLUMN, OUTBOX_TABLE } from '../db/schema/local';
import { SYNC_META_KEY, writeSyncMeta } from '../db/sync-meta';
import { failingDb } from '../db/testing/failing-db';
import { openMigratedNodeDb } from '../db/testing/node-local-db';
import { queuedCommands } from '../db/testing/queued-commands';
import { snapshotLocalDb } from '../db/testing/snapshot';
import { createAppStore } from '../store/app-store';
import { selectUnsent } from '../store/selectors';
import { settingsInput } from '../store/testing/harness';
import { createShownCatalogStore } from '../store/shown-catalog-store';
import { createToastStore, TOAST_KIND } from '../store/toast-store';
import { SYNC_RETRY_BASE_MS } from '../sync/constants';
import { SYNC_ERROR_KIND } from '../sync/report-sync-error';
import {
  type Answer,
  controlledFetch,
  errorResponse,
  jsonResponse,
  memoryStorage,
  persistedSession,
  rowsResponse,
  testServerClient,
} from '../sync/testing/controlled-server';
import { manualTimers, settle } from '../sync/testing/manual-timers';
import { batchesOf, commandsOf, sentIds } from '../sync/testing/recorded-batches';
import { createRuntime } from './create-runtime';

// «Повторить», «Убрать» and its «Отменить» (requirements 8 «Сервер не принял изменение») through the
// production runtime and the real supabase-js client; the server is a controlled fetch. Against the
// server's own SQL: supabase/tests/phone-refusal.test.ts.

type Edit = Parameters<typeof settingsInput>[0];

/** The server's settings row as PostgREST gives it: snake_case, an offset, a column of its own. */
const serverRow = (fields: Partial<UserSettings> = {}) => ({
  ...Object.fromEntries(
    Object.entries(makeSettings(fields)).map(([name, value]) => [snakeOf(name), value]),
  ),
  client_ts: TEST_NOW.replace(/(\.0+)?Z$/, '+00:00'),
  updated_at: TEST_NOW.replace(/(\.0+)?Z$/, '+00:00'),
  created_at: TEST_NOW,
});

type Setup = {
  /** The edits made, in order; the server refused those `refused` names by place. */
  readonly edits: readonly Edit[];
  readonly refused: readonly number[];
  /** What a read of the server's copy gives; its settings are otherwise the first ones. */
  readonly read?: () => Response | Promise<Response>;
  readonly apply?: Answer;
};

const setup = ({ edits, refused, read, apply }: Setup) => {
  const db = failingDb(openMigratedNodeDb());
  writeSyncMeta(db, SYNC_META_KEY.UserId, TEST_ID.User);
  writeSyncMeta(db, SYNC_META_KEY.RegisteredUserId, TEST_ID.User);
  const storage = memoryStorage();
  storage.setSession(persistedSession(TEST_ID.User));
  const server = controlledFetch((request) => {
    // The catalog the runtime fetches after a pass: nothing newer.
    if (request.read?.table === CATALOG_TABLE.Exercises) return rowsResponse([]);
    if (request.read !== undefined) return (read ?? (() => rowsResponse([serverRow()])))();
    return apply === undefined
      ? jsonResponse(200, appliedAnswer(commandsOf(request)))
      : apply(request);
  });
  const reported: string[] = [];
  const store = createAppStore();
  const toasts = createToastStore();
  const timers = manualTimers();
  const app = { active: true };
  let ids = 500;
  let ticks = -1;
  const startApp = () =>
    createRuntime({
      db,
      store,
      toasts,
      shownCatalog: createShownCatalogStore(),
      client: testServerClient(storage, server.fetch, timers),
      deviceId: TEST_ID.Device,
      locale: LOCALE.Ru,
      shippedCatalog: makeCatalog(1, SQUAT),
      clock: () => new Date(testIsoAt((ticks += 1))),
      newId: () => testUuid((ids += 1)),
      timers,
      report: (kind) => reported.push(kind),
      nameUser: () => undefined,
      isActive: () => app.active,
    });
  const edit = (patch: Edit): string => {
    const result = runtime.dispatch(settingsInput(patch));
    if (!result.ok) throw new Error(result.reason);
    return result.command.commandId;
  };
  let runtime = startApp();
  const made = edits.map(edit);
  for (const place of refused) {
    markOutboxRefused(db, made[place] ?? '', REFUSAL_REASON.InvalidPayload);
  }
  // The passes the edits woke are dropped with the app that made them; this one found the refusal.
  runtime.sync.pause();
  runtime = startApp();
  reported.length = 0;
  return {
    db,
    storage,
    server,
    timers,
    store,
    toasts,
    reported,
    made,
    edit,
    refusal: runtime.refusal,
    /** The app's return to the foreground, or its start: the pass runs to its end. */
    open: async () => {
      app.active = true;
      runtime.sync.resume();
      timers.advance(0);
      await settle();
    },
    leave: () => {
      app.active = false;
      runtime.sync.pause();
    },
    /** Lets `ms` pass, with what it starts. */
    pass: async (ms: number) => {
      timers.advance(ms);
      timers.advance(0);
      await settle();
    },
    /** Runs what is due now to its end. */
    sync: async () => {
      timers.advance(0);
      await settle();
    },
    row: () => db.all(`SELECT * FROM ${TABLE_NAME.UserSettings}`)[0],
    shown: () => store.getState().settings,
    toast: () => {
      const { current } = toasts.getState();
      return current === null ? null : formatMessage(LOCALE.Ru, current.message);
    },
    undo: () => {
      const { current } = toasts.getState();
      if (current?.kind !== TOAST_KIND.Discarded) throw new Error('no «Отменить»');
      current.undo();
    },
  };
};

type Phone = ReturnType<typeof setup>;

const NOT_DISCARDED = 'Сейчас не получилось убрать, ничего не изменено';
const NOT_UNDONE = formatMessage(LOCALE.Ru, { key: 'toast.undoFailed' });

/** A refusal in the middle of what was made: the theme; the rest timer waits behind it. */
const REFUSED_THEME: Setup = {
  edits: [{ theme: 'night' }, { restTimerEnabled: false }],
  refused: [0],
};
/** The waiting edit wrote the field of the refused one too. */
const OVERWRITTEN: Setup = {
  edits: [{ theme: 'night' }, { theme: 'clay' }],
  refused: [0],
};

describe('«Повторить»', () => {
  it('sends the refused commands again under new ids, each in its own place', async () => {
    const phone = setup({
      edits: [{ theme: 'night' }, { weightUnit: 'lb' }, { theme: 'clay' }, { distanceUnit: 'mi' }],
      refused: [0, 2],
    });
    const places = () =>
      phone.db.all(
        `SELECT ${OUTBOX_COLUMN.seq}, ${OUTBOX_COLUMN.clientTs} FROM ${OUTBOX_TABLE} ORDER BY ${OUTBOX_COLUMN.seq}`,
      );
    const before = places();
    const row = phone.row();
    phone.refusal.retry();
    const queue = queuedCommands(phone.db);
    expect(queue.map(([, reason]) => reason)).toEqual([null, null, null, null]);
    const ids = queue.map(([id]) => id);
    expect([ids[1], ids[3]]).toEqual([phone.made[1], phone.made[3]]);
    expect(phone.made).not.toContain(ids[0]);
    expect(phone.made).not.toContain(ids[2]);
    expect(places()).toEqual(before);
    expect(phone.store.getState().sync).toMatchObject({ pending: 4, refused: 0 });
    await phone.sync();
    expect(sentIds(phone.server.requests)).toEqual(ids);
    const themes = batchesOf(phone.server.requests)
      .flatMap(commandsOf)
      .map(({ payload }) => payload);
    expect(themes).toEqual([
      { theme: 'night' },
      { weightUnit: 'lb' },
      { theme: 'clay' },
      { distanceUnit: 'mi' },
    ]);
    expect(queuedCommands(phone.db)).toEqual([]);
    expect(phone.row()).toEqual(row);
  });

  it('tapped twice, sends each once', async () => {
    const phone = setup(REFUSED_THEME);
    phone.refusal.retry();
    phone.refusal.retry();
    await phone.sync();
    phone.refusal.retry();
    await phone.sync();
    expect(sentIds(phone.server.requests)).toHaveLength(2);
    expect(phone.reported).toEqual([]);
  });

  it.each([
    [
      'cannot be read',
      (phone: Phone) => {
        phone.db.run(
          `UPDATE ${OUTBOX_TABLE} SET ${OUTBOX_COLUMN.envelope} = '{' WHERE ${OUTBOX_COLUMN.commandId} = ?`,
          [phone.made[0] ?? ''],
        );
      },
    ],
    [
      'cannot be written',
      (phone: Phone) => {
        phone.db.failOnce(`INSERT INTO ${OUTBOX_TABLE}`);
      },
    ],
  ])('changes nothing and says so when the queue %s', async (_, damage) => {
    const phone = setup(REFUSED_THEME);
    damage(phone);
    const before = snapshotLocalDb(phone.db);
    phone.refusal.retry();
    await phone.sync();
    expect(snapshotLocalDb(phone.db)).toEqual(before);
    expect(phone.toast()).toBe(formatMessage(LOCALE.Ru, { key: 'toast.gestureFailed' }));
    expect(phone.reported).toEqual([SYNC_ERROR_KIND.Local]);
    expect(phone.server.requests).toEqual([]);
  });
});

describe('«Убрать»', () => {
  it('takes the server’s copy with the waiting change over it, then the queue goes on', async () => {
    const phone = setup({
      ...REFUSED_THEME,
      read: () => rowsResponse([serverRow({ weightUnit: 'lb' })]),
    });
    await phone.refusal.discard();
    expect(phone.server.reads()).toEqual([
      { table: TABLE_NAME.UserSettings, query: `?select=*&user_id=in.(${TEST_ID.User})` },
    ]);
    expect(phone.server.requests[0]?.authorization).toBe(`Bearer ${TEST_ID.User}`);
    // The server's theme and unit; the rest timer is the waiting change's, and so is its time.
    const after = { theme: 'chalk', weightUnit: 'lb', restTimerEnabled: false };
    expect(phone.shown()).toMatchObject(after);
    expect(phone.row()).toMatchObject({
      theme: 'chalk',
      weight_unit: 'lb',
      client_ts: testIsoAt(2),
    });
    expect(queuedCommands(phone.db)).toEqual([[phone.made[1], null]]);
    expect(phone.store.getState().sync).toMatchObject({ pending: 1, refused: 0 });
    expect(phone.toast()).toBe('Убрано: 1 изменение');
    await phone.sync();
    expect(sentIds(phone.server.requests)).toEqual([phone.made[1]]);
    expect(queuedCommands(phone.db)).toEqual([]);
    expect(phone.shown()).toMatchObject(after);
  });

  const notRead = {
    'the server failed': () => errorResponse(503, 'PGRST001'),
    'there is no network': () => Promise.reject(new TypeError('no network')),
    'the row is not in the answer': () => rowsResponse([]),
    'the answer says there are more rows': () => rowsResponse([serverRow()], 2),
    'the answer does not say how many rows there are': () => jsonResponse(200, [serverRow()]),
    'a field is missing': () => rowsResponse([{ ...serverRow(), theme: undefined }]),
    'a value is not one the phone knows': () => rowsResponse([{ ...serverRow(), theme: 'neon' }]),
    'the row is another one': () => rowsResponse([serverRow({ userId: TEST_ID.OtherUser })]),
    'the body is no list': () => jsonResponse(200, { ok: true }),
  };
  it.each(Object.entries(notRead))('changes nothing when %s', async (_, read) => {
    const phone = setup({ ...REFUSED_THEME, read });
    const before = snapshotLocalDb(phone.db);
    const shown = phone.shown();
    await phone.refusal.discard();
    await phone.sync();
    expect(snapshotLocalDb(phone.db)).toEqual(before);
    expect(phone.shown()).toBe(shown);
    expect(phone.toast()).toBe(NOT_DISCARDED);
    // One request: the SDK's own retries are off, the user tries again.
    expect(phone.server.reads()).toHaveLength(1);
    expect(phone.store.getState().sync).toMatchObject({ refused: 1, pending: 1 });
    expect(batchesOf(phone.server.requests)).toEqual([]);
  });

  it.each([`INSERT INTO ${TABLE_NAME.UserSettings}`, `DELETE FROM ${OUTBOX_TABLE}`])(
    'changes nothing when the phone fails at «%s»',
    async (statement) => {
      const phone = setup(REFUSED_THEME);
      const before = snapshotLocalDb(phone.db);
      phone.db.failOnce(statement);
      await phone.refusal.discard();
      expect(snapshotLocalDb(phone.db)).toEqual(before);
      expect(phone.toast()).toBe(NOT_DISCARDED);
      expect(phone.reported).toEqual([SYNC_ERROR_KIND.Local]);
    },
  );

  it('without a session asks the server nothing, and the phone knows it is lost', async () => {
    const phone = setup(REFUSED_THEME);
    phone.storage.setSession(null);
    const before = snapshotLocalDb(phone.db);
    await phone.refusal.discard();
    expect(snapshotLocalDb(phone.db)).toEqual(before);
    expect(phone.server.reads()).toEqual([]);
    expect(phone.store.getState().sync.isSessionLost).toBe(true);
    expect(phone.toast()).toBe(NOT_DISCARDED);
  });

  it('tapped twice, reads and discards once', async () => {
    const phone = setup(REFUSED_THEME);
    await Promise.all([phone.refusal.discard(), phone.refusal.discard()]);
    await phone.refusal.discard();
    expect(phone.server.reads()).toHaveLength(1);
    expect(phone.toast()).toBe('Убрано: 1 изменение');
  });

  it('changes nothing when «Повторить» came first, during the read', async () => {
    let answer: (response: Response) => void = () => undefined;
    const phone = setup({
      ...REFUSED_THEME,
      read: () =>
        new Promise((resolve) => {
          answer = resolve;
        }),
    });
    const discarding = phone.refusal.discard();
    await settle();
    phone.refusal.retry();
    const before = snapshotLocalDb(phone.db);
    answer(rowsResponse([serverRow()]));
    await discarding;
    expect(snapshotLocalDb(phone.db)).toEqual(before);
    expect(phone.toast()).toBe(NOT_DISCARDED);
    expect(phone.reported).toEqual([]);
  });

  it('keeps an edit made during the read, over the server’s copy', async () => {
    let answer: (response: Response) => void = () => undefined;
    const phone = setup({
      ...REFUSED_THEME,
      read: () =>
        new Promise((resolve) => {
          answer = resolve;
        }),
    });
    const discarding = phone.refusal.discard();
    await settle();
    const late = phone.edit({ distanceUnit: 'mi' });
    answer(rowsResponse([serverRow()]));
    await discarding;
    expect(phone.shown()).toMatchObject({
      theme: 'chalk',
      restTimerEnabled: false,
      distanceUnit: 'mi',
    });
    expect(queuedCommands(phone.db).map(([id]) => id)).toEqual([phone.made[1], late]);
  });

  it('takes the place of the «Отменить» of an older edit', async () => {
    const phone = setup(REFUSED_THEME);
    // Its inverse still holds the refused theme.
    phone.edit({ theme: 'clay' });
    expect(phone.toasts.getState().current?.kind).toBe(TOAST_KIND.Undo);
    await phone.refusal.discard();
    expect(phone.toasts.getState().current?.kind).toBe(TOAST_KIND.Discarded);
  });
});

describe('«Отменить» of a discard', () => {
  it.each([
    ['one refused change', REFUSED_THEME],
    ['a field a waiting change wrote after it', OVERWRITTEN],
    [
      'two refused changes and what waits between them',
      { edits: [{ theme: 'night' }, { weightUnit: 'lb' }, { theme: 'clay' }], refused: [0, 2] },
    ],
  ] as const)('puts the rows and the queue back exactly: %s', async (_, options) => {
    const phone = setup(options);
    const before = snapshotLocalDb(phone.db);
    const shown = phone.shown();
    await phone.refusal.discard();
    expect(snapshotLocalDb(phone.db)).not.toEqual(before);
    phone.undo();
    expect(snapshotLocalDb(phone.db)).toEqual(before);
    expect(phone.shown()).toEqual(shown);
    expect(phone.store.getState().sync.refused).toBe(options.refused.length);
    // The refusal holds the queue again.
    await phone.sync();
    expect(batchesOf(phone.server.requests)).toEqual([]);
  });

  it('once the waiting change was sent, brings the refused one back and not the sent one', async () => {
    const phone = setup(REFUSED_THEME);
    await phone.refusal.discard();
    await phone.sync();
    phone.undo();
    expect(queuedCommands(phone.db)).toEqual([[phone.made[0], REFUSAL_REASON.InvalidPayload]]);
    expect(phone.shown()).toMatchObject({ theme: 'night', restTimerEnabled: false });
  });

  it('while the waiting change is being sent, does the same', async () => {
    let answer: () => void = () => undefined;
    const phone = setup({
      ...REFUSED_THEME,
      apply: (request) =>
        new Promise((resolve) => {
          answer = () => {
            resolve(jsonResponse(200, appliedAnswer(commandsOf(request))));
          };
        }),
    });
    await phone.refusal.discard();
    await phone.sync();
    phone.undo();
    expect(queuedCommands(phone.db)).toHaveLength(2);
    answer();
    await settle();
    expect(queuedCommands(phone.db)).toEqual([[phone.made[0], REFUSAL_REASON.InvalidPayload]]);
    expect(phone.shown()).toMatchObject({ theme: 'night', restTimerEnabled: false });
  });

  it('changes nothing and says so after a new edit of the row', async () => {
    const phone = setup(REFUSED_THEME);
    await phone.refusal.discard();
    const { undo } = phone;
    const { current } = phone.toasts.getState();
    phone.edit({ weightUnit: 'lb' });
    const before = snapshotLocalDb(phone.db);
    phone.toasts.setState({ current });
    undo();
    expect(snapshotLocalDb(phone.db)).toEqual(before);
    expect(phone.toast()).toBe(NOT_UNDONE);
    expect(phone.shown()).toMatchObject({ weightUnit: 'lb', theme: 'chalk' });
  });

  describe('when a waiting change wrote the same field', () => {
    it('nothing is sent while it is offered: it works to the last moment', async () => {
      const phone = setup(OVERWRITTEN);
      await phone.open();
      const before = snapshotLocalDb(phone.db);
      await phone.refusal.discard();
      await phone.pass(UNDO_WINDOW_MS - 1);
      expect(batchesOf(phone.server.requests)).toEqual([]);
      phone.undo();
      expect(snapshotLocalDb(phone.db)).toEqual(before);
      // The refusal holds the queue again, and no timer is left.
      await phone.pass(UNDO_WINDOW_MS);
      expect(batchesOf(phone.server.requests)).toEqual([]);
      expect(phone.timers.pending()).toEqual([]);
    });

    it('after it, the waiting change is sent with an edit made meanwhile', async () => {
      const phone = setup(OVERWRITTEN);
      await phone.open();
      await phone.refusal.discard();
      const late = phone.edit({ weightUnit: 'lb' });
      await phone.pass(UNDO_WINDOW_MS - 1);
      expect(batchesOf(phone.server.requests)).toEqual([]);
      await phone.pass(1);
      expect(sentIds(phone.server.requests)).toEqual([phone.made[1], late]);
      expect(queuedCommands(phone.db)).toEqual([]);
      expect(phone.timers.pending()).toEqual([]);
    });

    it('the return to the foreground sends earlier; then it changes nothing and says so', async () => {
      const phone = setup({ ...OVERWRITTEN, apply: () => new Promise(() => undefined) });
      await phone.open();
      await phone.refusal.discard();
      phone.leave();
      await phone.open();
      expect(batchesOf(phone.server.requests)).toHaveLength(1);
      // Put back and sent again, the refused theme would win over the later one on the server.
      const before = snapshotLocalDb(phone.db);
      phone.undo();
      expect(snapshotLocalDb(phone.db)).toEqual(before);
      expect(phone.toast()).toBe(NOT_UNDONE);
    });

    describe('a pass inside the window decides when the next one runs, the old end nothing', () => {
      /** Discards, then returns to the foreground a second later, inside the window. */
      const returnInside = async (apply: Answer, beforeReturn?: (phone: Phone) => void) => {
        const phone = setup({ ...OVERWRITTEN, apply });
        await phone.open();
        await phone.refusal.discard();
        phone.leave();
        await phone.pass(1_000);
        beforeReturn?.(phone);
        await phone.open();
        return phone;
      };
      const batches = (phone: Phone) => batchesOf(phone.server.requests).length;

      it('a new refusal holds past it, and past an «Отменить» that failed', async () => {
        const phone = await returnInside((request) =>
          jsonResponse(200, {
            results: [
              refusedOutcome(
                0,
                commandsOf(request)[0]?.commandId ?? '',
                REFUSAL_REASON.InvalidPayload,
              ),
            ],
          }),
        );
        expect(phone.timers.pending()).toEqual([]);
        phone.undo();
        expect(phone.toast()).toBe(NOT_UNDONE);
        expect(phone.timers.pending()).toEqual([]);
        await phone.pass(UNDO_WINDOW_MS);
        expect(batches(phone)).toBe(1);
      });

      it('a failed request backs off past it, and past an «Отменить» that failed', async () => {
        const phone = await returnInside(() => errorResponse(500, 'XX000'));
        expect(phone.timers.pending()).toEqual([SYNC_RETRY_BASE_MS]);
        phone.undo();
        expect(phone.toast()).toBe(NOT_UNDONE);
        expect(phone.timers.pending()).toEqual([SYNC_RETRY_BASE_MS]);
        await phone.pass(SYNC_RETRY_BASE_MS);
        expect(phone.timers.pending()).toEqual([2 * SYNC_RETRY_BASE_MS]);
        // The old end of the window passes inside the second backoff.
        await phone.pass(2 * SYNC_RETRY_BASE_MS - 1);
        expect(batches(phone)).toBe(2);
        await phone.pass(1);
        expect(batches(phone)).toBe(3);
      });

      it('a pass that failed before it sent anything does too, and «Отменить» still works', async () => {
        const phone = await returnInside(
          () => errorResponse(500, 'XX000'),
          ({ db }) => {
            db.failOnce(`FROM ${OUTBOX_TABLE}`);
          },
        );
        expect(phone.timers.pending()).toEqual([SYNC_RETRY_BASE_MS]);
        phone.undo();
        expect(queuedCommands(phone.db)[0]).toEqual([phone.made[0], REFUSAL_REASON.InvalidPayload]);
        await phone.pass(UNDO_WINDOW_MS);
        expect(batches(phone)).toBe(0);
        expect(phone.timers.pending()).toEqual([]);
      });
    });

    it('its end in the background sends nothing; the return does', async () => {
      const phone = setup(OVERWRITTEN);
      await phone.open();
      await phone.refusal.discard();
      phone.leave();
      await phone.pass(UNDO_WINDOW_MS);
      expect(batchesOf(phone.server.requests)).toEqual([]);
      await phone.open();
      expect(sentIds(phone.server.requests)).toEqual([phone.made[1]]);
    });

    it('a second decision before its end starts the sending at once, and no other later', async () => {
      let isRefusing = true;
      const phone = setup({
        ...OVERWRITTEN,
        apply: (request) => {
          const sent = commandsOf(request);
          const refusal = refusedOutcome(
            0,
            sent[0]?.commandId ?? '',
            REFUSAL_REASON.InvalidPayload,
          );
          return jsonResponse(200, isRefusing ? { results: [refusal] } : appliedAnswer(sent));
        },
      });
      await phone.open();
      await phone.refusal.discard();
      // The return sends the waiting change, which is refused in its turn.
      phone.leave();
      await phone.open();
      expect(queuedCommands(phone.db)).toEqual([[phone.made[1], REFUSAL_REASON.InvalidPayload]]);
      isRefusing = false;
      phone.refusal.retry();
      expect(phone.timers.pending()).toEqual([0]);
      await phone.pass(0);
      expect(queuedCommands(phone.db)).toEqual([]);
      expect(phone.timers.pending()).toEqual([]);
    });

    it('the stop of the runtime drops its timer, also when the discard ends after the stop', async () => {
      const phone = setup(OVERWRITTEN);
      await phone.open();
      await phone.refusal.discard();
      phone.refusal.stop();
      expect(phone.timers.pending()).toEqual([]);
      for (const options of [OVERWRITTEN, REFUSED_THEME]) {
        const late = setup(options);
        await late.open();
        const discarding = late.refusal.discard();
        late.refusal.stop();
        await discarding;
        expect(late.timers.pending()).toEqual([]);
      }
    });
  });

  it('changes nothing when the phone fails, and a second tap does nothing', async () => {
    const phone = setup(REFUSED_THEME);
    await phone.refusal.discard();
    const { current } = phone.toasts.getState();
    const before = snapshotLocalDb(phone.db);
    phone.db.failOnce(`INSERT INTO ${OUTBOX_TABLE}`);
    phone.undo();
    expect(snapshotLocalDb(phone.db)).toEqual(before);
    expect(phone.toast()).toBe(NOT_UNDONE);
    expect(phone.reported).toEqual([SYNC_ERROR_KIND.Local]);
    phone.toasts.setState({ current });
    phone.undo();
    expect(snapshotLocalDb(phone.db)).toEqual(before);
  });
});

// Requirements 8: the line, once shown, is there until everything has left; it never flashes.
describe('the line «Не отправлено» around a decision', () => {
  const applied: Answer = (request) => jsonResponse(200, appliedAnswer(commandsOf(request)));
  const ALONE: Setup = { edits: [{ theme: 'night' }], refused: [0] };

  /** The phone after the pass that found the refusal, and every number shown since, no repeat. */
  const shownFrom = async (options: Setup) => {
    const phone = setup(options);
    await phone.open();
    const shown = [selectUnsent(phone.store.getState())];
    phone.store.subscribe((state) => {
      const next = selectUnsent(state);
      if (next !== shown.at(-1)) shown.push(next);
    });
    return { phone, shown };
  };

  /** A server whose answer to a batch the test gives. */
  const slow = () => {
    let end: (answer: Answer) => void = () => undefined;
    const apply: Answer = (request) =>
      new Promise((resolve) => {
        end = (answer) => {
          resolve(answer(request));
        };
      });
    return {
      apply,
      answer: async (answer: Answer) => {
        end(answer);
        await settle();
      },
    };
  };

  it('stays while «Отменить» holds the sending, and goes with it', async () => {
    const { phone, shown } = await shownFrom(OVERWRITTEN);
    await phone.refusal.discard();
    await phone.pass(UNDO_WINDOW_MS - 1);
    expect(shown).toEqual([1]);
    await phone.pass(1);
    expect(shown).toEqual([1, 0]);
  });

  it('stays through the «Отменить» of a discard', async () => {
    const { phone, shown } = await shownFrom(OVERWRITTEN);
    await phone.refusal.discard();
    phone.undo();
    await phone.sync();
    expect(shown).toEqual([1]);
  });

  it('does not come back with an «Отменить» after everything left', async () => {
    const { phone, shown } = await shownFrom(REFUSED_THEME);
    await phone.refusal.discard();
    await phone.sync();
    phone.undo();
    await phone.sync();
    expect(phone.store.getState().sync).toMatchObject({ pending: 0, refused: 1 });
    expect(shown).toEqual([1, 0]);
  });

  it('«Повторить» with a change that waited: both are counted until the answer', async () => {
    const { apply, answer } = slow();
    const { phone, shown } = await shownFrom({ ...REFUSED_THEME, apply });
    phone.refusal.retry();
    await phone.sync();
    expect(shown).toEqual([1, 2]);
    await answer(applied);
    expect(shown).toEqual([1, 2, 0]);
  });

  it('«Повторить» with nothing that waited: no line, however slow the answer', async () => {
    const { apply, answer } = slow();
    const { phone, shown } = await shownFrom({ ...ALONE, apply });
    phone.refusal.retry();
    await phone.sync();
    expect(batchesOf(phone.server.requests)).toHaveLength(1);
    await answer(applied);
    expect(queuedCommands(phone.db)).toEqual([]);
    expect(shown).toEqual([0]);
  });

  it.each([
    ['with a change that waited, it stays', REFUSED_THEME, [1, 2]],
    ['with nothing that waited, it appears', ALONE, [0, 1]],
  ])('«Повторить» whose sending failed: %s', async (_, options, expected) => {
    const { phone, shown } = await shownFrom({
      ...options,
      apply: () => errorResponse(500, 'XX000'),
    });
    phone.refusal.retry();
    await phone.sync();
    expect(shown).toEqual(expected);
  });
});
