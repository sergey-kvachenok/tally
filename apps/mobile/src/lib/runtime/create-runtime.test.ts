import { REFUSAL_REASON } from '@tally/shared/commands';
import { CATALOG_TABLE, DEFAULT_SETTINGS, LOCALE, LOCALES, TABLE_NAME } from '@tally/shared/model';
import {
  appliedAnswer,
  fixedClock,
  refusedOutcome,
  TEST_ID,
  TEST_NOW,
  testUuid,
  makeCatalog,
  SQUAT,
} from '@tally/shared/testing';
import { describe, expect, it, vi } from 'vitest';

import type { LocalDb } from '../db/local-db';
import { countOutbox, markOutboxRefused, readOutboxBatch } from '../db/outbox';
import { createSqliteReadModel } from '../db/sqlite-read-model';
import { readSyncMeta, SYNC_META_KEY, SYNC_META_TABLE, writeSyncMeta } from '../db/sync-meta';
import { failingDb, INJECTED_FAILURE } from '../db/testing/failing-db';
import { openMigratedNodeDb } from '../db/testing/node-local-db';
import { queuedCommands } from '../db/testing/queued-commands';
import { snapshotLocalDb } from '../db/testing/snapshot';
import { storedCatalog } from '../db/testing/stored-catalog';
import { createAppStore } from '../store/app-store';
import { selectUnsent } from '../store/selectors';
import { createShownCatalogStore } from '../store/shown-catalog-store';
import { settingsInput } from '../store/testing/harness';
import { createToastStore } from '../store/toast-store';
import { CLIENT_RPC } from '../sync/client-rpc.generated';
import { SYNC_RETRY_BASE_MS } from '../sync/constants';
import { SYNC_CLASS, SYNC_STOP } from '../sync/outcome-class';
import { SYNC_ERROR_KIND } from '../sync/report-sync-error';
import {
  type Answer,
  controlledFetch,
  jsonResponse,
  type MemoryStorage,
  memoryStorage,
  persistedSession,
  rowsResponse,
  testServerClient,
} from '../sync/testing/controlled-server';
import { manualTimers, settle } from '../sync/testing/manual-timers';
import { batchesOf, commandsOf } from '../sync/testing/recorded-batches';
import { createRuntime } from './create-runtime';

// The runtime's start, before an account and with one, and the moment it gets one
// (create-runtime.ts). The binding itself: account-binding.test.ts; against the server's SQL:
// supabase/tests/phone-first-binding.test.ts.

/** The first id the runtime asks for: the provisional owner of a phone without an account. */
const PROVISIONAL = testUuid(501);

/** A server that signs the phone up, registers it and applies every batch. */
const willing: Answer = (request) => {
  if (request.isSignUp) return jsonResponse(200, persistedSession(TEST_ID.User));
  if (request.rpc === CLIENT_RPC.RegisterDevice.name) return jsonResponse(200, { open: true });
  return jsonResponse(200, appliedAnswer(commandsOf(request)));
};

type StartOptions = {
  readonly answer?: Answer;
  readonly storage?: MemoryStorage;
  /** Runs before the user is named, and may throw. */
  readonly beforeNaming?: () => void;
  readonly isActive?: () => boolean;
};

const start = (db: LocalDb, options: StartOptions = {}) => {
  let ids = 500;
  const reported: string[] = [];
  const named: string[] = [];
  const store = createAppStore();
  const shownCatalog = createShownCatalogStore();
  const timers = manualTimers();
  const server = controlledFetch(options.answer ?? willing);
  const runtime = createRuntime({
    db,
    store,
    toasts: createToastStore(),
    shownCatalog,
    client: testServerClient(options.storage ?? memoryStorage(), server.fetch, manualTimers()),
    deviceId: TEST_ID.Device,
    locale: LOCALE.Pl,
    shippedCatalog: makeCatalog(1, SQUAT),
    clock: fixedClock(),
    newId: () => testUuid((ids += 1)),
    timers,
    report: (kind) => reported.push(kind),
    nameUser: (userId) => {
      options.beforeNaming?.();
      named.push(userId);
    },
    isActive: options.isActive ?? (() => true),
  });
  return { runtime, store, shownCatalog, timers, server, reported, named };
};

const openBoundDb = (): LocalDb => {
  const db = openMigratedNodeDb();
  writeSyncMeta(db, SYNC_META_KEY.UserId, TEST_ID.User);
  return db;
};

const seedOf = (db: LocalDb): unknown =>
  JSON.parse(readSyncMeta(db, SYNC_META_KEY.FirstSettingsRow) ?? 'null');

const settingsOf = (db: LocalDb, owner: string) =>
  createSqliteReadModel(db, owner).getSettings(owner);

describe('the start of the runtime', () => {
  it.each([
    ['before an account, for a provisional owner', openMigratedNodeDb, PROVISIONAL, []],
    ['with an account, for its user', openBoundDb, TEST_ID.User, [TEST_ID.User]],
  ])('%s: the first settings row, its seed and the store, no request', (...c) => {
    const [, open, owner, users] = c;
    const db = open();
    const { store, server, named } = start(db);
    const expected = {
      userId: owner,
      locale: LOCALE.Pl,
      ...DEFAULT_SETTINGS,
      clientTs: TEST_NOW,
      updatedAt: TEST_NOW,
    };
    expect(settingsOf(db, owner)).toMatchObject(expected);
    expect(seedOf(db)).toEqual(expected);
    expect(store.getState().settings).toMatchObject({ locale: LOCALE.Pl });
    expect(server.requests).toEqual([]);
    // Error reports name an account's user, never a provisional owner.
    expect(named).toEqual(users);
  });

  it('writes neither the row nor the seed when one of them fails; the next start writes both', () => {
    const db = failingDb(openBoundDb());
    const before = snapshotLocalDb(db);
    // The row is written by then: the seed is the one write to sync_meta of a bound first start.
    db.failOnce(`INSERT INTO ${SYNC_META_TABLE}`);
    expect(() => start(db)).toThrow(INJECTED_FAILURE);
    expect(snapshotLocalDb(db)).toEqual(before);
    start(db);
    expect(seedOf(db)).toMatchObject({ userId: TEST_ID.User, locale: LOCALE.Pl });
    expect(settingsOf(db, TEST_ID.User)).toMatchObject({ locale: LOCALE.Pl });
  });

  it('keeps the owner, the row and the seed as they are on the next start', () => {
    const db = openMigratedNodeDb();
    const { runtime } = start(db);
    const seed = seedOf(db);
    runtime.dispatch(settingsInput({ theme: 'night' }));
    start(db);
    expect(readSyncMeta(db, SYNC_META_KEY.ProvisionalOwnerId)).toBe(PROVISIONAL);
    expect(seedOf(db)).toEqual(seed);
    expect(db.all(`SELECT theme FROM ${TABLE_NAME.UserSettings}`)).toEqual([{ theme: 'night' }]);
  });

  it('reports once, at start, a refused command still waiting from an earlier run', () => {
    const db = openBoundDb();
    const { runtime } = start(db);
    const dispatched = runtime.dispatch(settingsInput({ theme: 'night' }));
    const [queued] = readOutboxBatch(db, 1);
    markOutboxRefused(db, String(queued?.commandId), REFUSAL_REASON.InvalidPayload);
    const { reported } = start(db);
    expect(dispatched.ok).toBe(true);
    expect(reported).toEqual([SYNC_ERROR_KIND.Refused]);
  });
});

describe('a phone that gets its account while it runs', () => {
  it('takes along the edits made meanwhile, and works for the account from then on', async () => {
    const db = openMigratedNodeDb();
    let signUp: (response: Response) => void = () => undefined;
    const { runtime, store, server, named } = start(db, {
      answer: (request) =>
        request.isSignUp
          ? new Promise((resolve) => {
              signUp = resolve;
            })
          : willing(request),
    });
    const { dispatch } = runtime;
    dispatch(settingsInput({ theme: 'night' }));
    const syncing = runtime.syncOnce();
    await settle();
    dispatch(settingsInput({ weightUnit: 'lb' }));
    expect(named).toEqual([]);
    signUp(jsonResponse(200, persistedSession(TEST_ID.User)));
    expect(await syncing).toEqual({ done: true });
    const sent = batchesOf(server.requests).flatMap(commandsOf);
    expect(sent.flatMap((command) => command.changes.map((change) => change.id))).toEqual([
      TEST_ID.User,
      TEST_ID.User,
    ]);
    expect(JSON.stringify(server.requests)).not.toContain(PROVISIONAL);
    expect(JSON.stringify(snapshotLocalDb(db))).not.toContain(PROVISIONAL);
    expect(named).toEqual([TEST_ID.User]);
    // The same dispatch, as a screen holds it: the edit is applied to the account's row.
    expect(dispatch(settingsInput({ theme: 'clay' })).ok).toBe(true);
    expect(settingsOf(db, TEST_ID.User)).toMatchObject({ theme: 'clay', weightUnit: 'lb' });
    expect(store.getState().settings).toMatchObject({ userId: TEST_ID.User, theme: 'clay' });
  });

  it('whose store could not be read right after: nothing is sent, the next pass shows it', async () => {
    const db = failingDb(openMigratedNodeDb());
    const { runtime, store, server, named, reported } = start(db, {
      answer: (request) => {
        // The first read of the settings after the sign-up is the store's of the account's row.
        if (request.isSignUp) db.failOnce(`SELECT * FROM ${TABLE_NAME.UserSettings}`);
        return willing(request);
      },
    });
    runtime.dispatch(settingsInput({ theme: 'night' }));
    expect(await runtime.syncOnce()).toMatchObject({ cls: SYNC_CLASS.LocalFailure });
    expect(readSyncMeta(db, SYNC_META_KEY.UserId)).toBe(TEST_ID.User);
    expect(server.rpcRequests()).toEqual([]);
    expect(await runtime.syncOnce()).toEqual({ done: true });
    expect(store.getState().settings).toMatchObject({ userId: TEST_ID.User, theme: 'night' });
    expect(named).toEqual([TEST_ID.User]);
    expect(reported).toEqual([SYNC_ERROR_KIND.Local]);
  });

  it('whose naming in the error reports failed: a dispatch before the retry is the account’s', async () => {
    const db = openMigratedNodeDb();
    let isFailing = true;
    const { runtime, store, server, named, reported } = start(db, {
      beforeNaming: () => {
        if (isFailing) throw new Error('no error reports');
      },
    });
    runtime.dispatch(settingsInput({ theme: 'night' }));
    expect(await runtime.syncOnce()).toMatchObject({ cls: SYNC_CLASS.LocalFailure });
    expect(runtime.dispatch(settingsInput({ weightUnit: 'lb' })).ok).toBe(true);
    const edited = { userId: TEST_ID.User, theme: 'night', weightUnit: 'lb' };
    expect(settingsOf(db, TEST_ID.User)).toMatchObject(edited);
    expect(store.getState().settings).toMatchObject(edited);
    expect(server.rpcRequests()).toEqual([]);
    isFailing = false;
    expect(await runtime.syncOnce()).toEqual({ done: true });
    expect(batchesOf(server.requests).flatMap(commandsOf)).toHaveLength(2);
    expect(JSON.stringify(server.requests)).not.toContain(PROVISIONAL);
    expect(named).toEqual([TEST_ID.User]);
    expect(reported).toEqual([SYNC_ERROR_KIND.Local]);
  });
});

describe('what the screens show as not sent', () => {
  /** Every number shown since the start, a repeat left out. */
  const shownBy = ({ store }: Pick<ReturnType<typeof start>, 'store'>): number[] => {
    const shown = [selectUnsent(store.getState())];
    store.subscribe((state) => {
      const next = selectUnsent(state);
      if (next !== shown.at(-1)) shown.push(next);
    });
    return shown;
  };
  const failing: Answer = (request) =>
    request.isSignUp || request.rpc === CLIENT_RPC.RegisterDevice.name
      ? willing(request)
      : jsonResponse(500, {});

  it('nothing from a dispatch to the answer that applied it', async () => {
    const phone = start(openMigratedNodeDb());
    const shown = shownBy(phone);
    phone.runtime.dispatch(settingsInput({ theme: 'night' }));
    expect(phone.store.getState().sync.pending).toBe(1);
    phone.timers.advance(0);
    await vi.waitFor(() => {
      expect(phone.store.getState().sync.pending).toBe(0);
    });
    await settle();
    expect(shown).toEqual([0]);
  });

  it('the waiting changes once a sending failed, until one sends them all', async () => {
    let answer = failing;
    const phone = start(openMigratedNodeDb(), { answer: (request) => answer(request) });
    const { runtime } = phone;
    const shown = shownBy(phone);
    runtime.dispatch(settingsInput({ theme: 'night' }));
    runtime.dispatch(settingsInput({ weightUnit: 'lb' }));
    await runtime.syncOnce();
    expect(shown).toEqual([0, 2]);
    // While the next try waits, a new change is counted at once.
    runtime.dispatch(settingsInput({ theme: 'clay' }));
    expect(shown).toEqual([0, 2, 3]);
    answer = willing;
    expect(await runtime.syncOnce()).toEqual({ done: true });
    runtime.dispatch(settingsInput({ theme: 'steel' }));
    // In two batches, the first one smaller after the failure: shown until the last one is through.
    expect(shown).toEqual([0, 2, 3, 2, 0]);
  });

  it('the change that waits behind a refused one: the sending is held', async () => {
    const phone = start(openMigratedNodeDb(), {
      answer: (request) => {
        if (request.rpc !== CLIENT_RPC.ApplyCommands.name) return willing(request);
        const commandId = commandsOf(request)[0]?.commandId ?? null;
        const refused = refusedOutcome(0, commandId, REFUSAL_REASON.InvalidPayload);
        return jsonResponse(200, { results: [refused] });
      },
    });
    const shown = shownBy(phone);
    phone.runtime.dispatch(settingsInput({ theme: 'night' }));
    phone.runtime.dispatch(settingsInput({ weightUnit: 'lb' }));
    expect(await phone.runtime.syncOnce()).toMatchObject({ stop: SYNC_STOP.Held });
    expect(phone.store.getState().sync).toMatchObject({ pending: 1, refused: 1 });
    expect(shown).toEqual([0, 1]);
  });

  it('a lost session, until a pass gets through again', async () => {
    const db = openBoundDb();
    const storage = memoryStorage();
    const { runtime, store } = start(db, { storage });
    runtime.dispatch(settingsInput({ theme: 'night' }));
    expect(await runtime.syncOnce()).toMatchObject({ cls: SYNC_CLASS.AuthLost });
    expect(store.getState().sync).toMatchObject({ isSessionLost: true, isStalled: true });
    storage.setSession(persistedSession(TEST_ID.User));
    expect(await runtime.syncOnce()).toEqual({ done: true });
    expect(store.getState().sync).toMatchObject({ isSessionLost: false, isStalled: false });
  });

  it('nothing new when a pass stopped only because the app left the foreground', async () => {
    let isActive = true;
    let answer: Answer = (request) => {
      isActive = false;
      return willing(request);
    };
    const phone = start(openMigratedNodeDb(), {
      answer: (request) => answer(request),
      isActive: () => isActive,
    });
    const { runtime } = phone;
    const shown = shownBy(phone);
    runtime.dispatch(settingsInput({ theme: 'night' }));
    expect(await runtime.syncOnce()).toMatchObject({ cls: SYNC_CLASS.Inactive });
    expect(shown).toEqual([0]);
    // After a failure such a stop does not hide the line either.
    isActive = true;
    answer = failing;
    await runtime.syncOnce();
    isActive = false;
    expect(await runtime.syncOnce()).toMatchObject({ cls: SYNC_CLASS.Inactive });
    expect(shown).toEqual([0, 1]);
  });
});

describe('what starts a pass', () => {
  it('a dispatch: its command is sent by the pass it woke', async () => {
    const db = openMigratedNodeDb();
    const { runtime, timers, server } = start(db);
    runtime.dispatch(settingsInput({ theme: 'night' }));
    expect(server.requests).toEqual([]);
    timers.advance(0);
    await vi.waitFor(() => {
      expect(countOutbox(db)).toEqual({ pending: 0, refused: 0 });
    });
    expect(batchesOf(server.requests)).toHaveLength(1);
    expect(timers.pending()).toEqual([]);
  });

  it('a gesture that dispatched and threw: nothing of it is queued or sent', async () => {
    const db = openMigratedNodeDb();
    const { runtime, timers, server } = start(db);
    const before = snapshotLocalDb(db);
    expect(() =>
      runtime.gesture(() => {
        runtime.dispatch(settingsInput({ theme: 'night' }));
        throw new Error('the gesture failed');
      }),
    ).toThrow('the gesture failed');
    expect(snapshotLocalDb(db)).toEqual(before);
    // The pass the dispatch woke runs to its end, and finds an empty queue.
    timers.advance(0);
    await vi.waitFor(() => {
      expect(readSyncMeta(db, SYNC_META_KEY.RegisteredUserId)).toBe(TEST_ID.User);
    });
    await settle();
    expect(queuedCommands(db)).toEqual([]);
    expect(batchesOf(server.requests)).toEqual([]);
  });

  it.each([
    ['that is not anonymous', { is_anonymous: false }],
    ['whose user id is not a UUID', { id: 'not-a-uuid' }],
  ])('a start and a return find a session %s: held, reported once', async (_, damage) => {
    const db = openMigratedNodeDb();
    const session = persistedSession(TEST_ID.User);
    const storage = memoryStorage();
    storage.setSession({ ...session, user: { ...session.user, ...damage } });
    const { runtime, timers, server, reported } = start(db, { storage });
    runtime.dispatch(settingsInput({ theme: 'night' }));
    const before = snapshotLocalDb(db);
    const resume = async () => {
      runtime.sync.resume();
      timers.advance(0);
      await settle();
      expect(timers.pending()).toEqual([]);
    };
    await resume();
    await resume();
    expect(snapshotLocalDb(db)).toEqual(before);
    expect(server.requests).toEqual([]);
    expect(reported).toEqual([SYNC_ERROR_KIND.Binding]);
  });
});

describe('the catalog', () => {
  const CATALOG_READ = CATALOG_TABLE.Exercises;
  const RENAMED_ROW = {
    slug: 'squat',
    type: 'weight_reps',
    equipment: null,
    muscle_group: 'quads',
    records_distance: false,
    records_time: false,
    records_reps: false,
    is_retired: false,
    catalog_version: 2,
    [CATALOG_TABLE.Names]: LOCALES.map((locale) => ({
      exercise_slug: 'squat',
      locale,
      name: 'Back squat',
    })),
    [CATALOG_TABLE.Synonyms]: [],
  };
  const answering =
    (catalog: Answer): Answer =>
    (request) =>
      request.read?.table === CATALOG_READ ? catalog(request) : willing(request);
  type Phone = ReturnType<typeof start>;
  const shownNames = ({ shownCatalog }: Phone) =>
    shownCatalog.getState().catalog?.map(({ names }) => names.ru);
  const reads = ({ server }: Phone) => server.reads().length;
  /** The app starts or returns: its pass, then the read of the catalog, answered or not. */
  const open = async (phone: Phone) => {
    phone.runtime.sync.resume();
    await sync(phone);
  };
  const sync = async (phone: Phone) => {
    const before = reads(phone);
    phone.timers.advance(0);
    await vi.waitFor(() => {
      expect(reads(phone)).toBe(before + 1);
    });
    await settle();
  };

  it('is on the phone after a first start, before any request', () => {
    const db = openMigratedNodeDb();
    const phone = start(db);
    const { server } = phone;
    expect(storedCatalog(db)).toMatchObject({ squat: { version: 1, ru: 'Присед' } });
    expect(shownNames(phone)).toEqual(['Присед']);
    expect(server.requests).toEqual([]);
  });

  it('is fetched once for a start and once for each return, after the sending', async () => {
    const db = openMigratedNodeDb();
    const phone = start(db, { answer: answering(() => rowsResponse([RENAMED_ROW])) });
    phone.runtime.dispatch(settingsInput({ theme: 'night' }));
    await open(phone);
    expect(storedCatalog(db)).toMatchObject({ squat: { version: 2, ru: 'Back squat' } });
    expect(shownNames(phone)).toEqual(['Back squat']);
    const order = phone.server.requests.map(({ rpc, read }) => rpc ?? read?.table ?? 'sign-up');
    const { RegisterDevice, ApplyCommands } = CLIENT_RPC;
    expect(order).toEqual(['sign-up', RegisterDevice.name, ApplyCommands.name, CATALOG_READ]);
    // The passes of later changes do not ask again.
    phone.runtime.dispatch(settingsInput({ theme: 'clay' }));
    phone.timers.advance(0);
    await settle();
    expect(batchesOf(phone.server.requests)).toHaveLength(2);
    expect(reads(phone)).toBe(1);
    await open(phone);
    expect(reads(phone)).toBe(2);
  });

  it('whose reading fails after a fetch stored it is shown at the next return, reported once', async () => {
    const db = failingDb(openMigratedNodeDb());
    const answers = [rowsResponse([RENAMED_ROW]), rowsResponse([])];
    const phone = start(db, {
      answer: answering(() => {
        // Only the statements that read for the screens name a column so; the fetch writes first.
        db.failOnce('AS exerciseSlug');
        return answers.shift() ?? Promise.reject(new TypeError('no network'));
      }),
    });
    await open(phone);
    const stored = storedCatalog(db);
    expect(stored).toMatchObject({ squat: { version: 2, ru: 'Back squat' } });
    expect(shownNames(phone)).toEqual(['Присед']);
    const asked = phone.server.requests.length;
    phone.runtime.sync.resume();
    // At once: the return itself shows it, whatever the server answers later.
    expect(shownNames(phone)).toEqual(['Back squat']);
    expect(phone.server.requests).toHaveLength(asked);
    await sync(phone);
    expect(storedCatalog(db)).toEqual(stored);
    expect(phone.reported).toEqual([SYNC_ERROR_KIND.Local]);
  });

  it.each<[string, Answer, readonly string[]]>([
    ['never answered', () => new Promise(() => undefined), []],
    ['failed without a network', () => Promise.reject(new TypeError('no network')), []],
    [
      'refused by the server',
      () => jsonResponse(500, { code: 'XX000', message: 'failed' }),
      [SYNC_ERROR_KIND.Send],
    ],
    [
      'answered with a row the app does not know',
      () => rowsResponse([{ ...RENAMED_ROW, type: 'stretching' }]),
      [SYNC_ERROR_KIND.MalformedAnswer],
    ],
  ])('whose fetch is %s: the changes go all the same, nothing shows as not sent', async (...c) => {
    const [, catalog, kinds] = c;
    const db = openMigratedNodeDb();
    const phone = start(db, { answer: answering(catalog) });
    const { runtime, store, server, reported, timers } = phone;
    const shown: number[] = [];
    store.subscribe((state) => shown.push(selectUnsent(state)));
    await open(phone);
    runtime.dispatch(settingsInput({ theme: 'night' }));
    timers.advance(0);
    await settle();
    expect(batchesOf(server.requests)).toHaveLength(1);
    expect(countOutbox(db)).toEqual({ pending: 0, refused: 0 });
    expect(store.getState().sync).toMatchObject({ isStalled: false, isSessionLost: false });
    expect(shown.every((count) => count === 0)).toBe(true);
    // The sync has nothing to try again; the catalog waits for the next return, and is reported once.
    expect(timers.pending()).not.toContain(SYNC_RETRY_BASE_MS);
    expect(storedCatalog(db)).toMatchObject({ squat: { version: 1, ru: 'Присед' } });
    expect(shownNames(phone)).toEqual(['Присед']);
    await open(phone);
    expect(reads(phone)).toBe(2);
    expect(reported).toEqual(kinds);
  });
});
