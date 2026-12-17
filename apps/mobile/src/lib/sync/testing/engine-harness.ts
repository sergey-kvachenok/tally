import { fixedClock, makeSettings, TEST_ID } from '@tally/shared/testing';

import type { LocalDb } from '../../db/local-db';
import { snakeOf } from '../../db/column-case';
import { seedChanges } from '../../db/testing/seed';
import { writeRowChanges } from '../../db/write-row-changes';
import { createHarness, type Harness } from '../../store/testing/harness';
import type { InstallInfo } from '../device-registration';
import type { SyncErrorKind } from '../report-sync-error';
import { SESSION_STATE } from '../session';
import type { SyncGateway } from '../supabase-gateway';
import { type SyncEngine, startSyncEngine } from '../sync-engine';
import { createFakeServer, type FakeServer, manualTimers, settle, TEST_INSTALL } from './fakes';
import { FAKE_ACCESS_TOKEN, fakeGateway } from './fake-gateway';
import { type FakeSession, fakeSession } from './fake-session';

// A dispatcher harness with a sync engine over the fake server, offline until goOnline.
// Every report of the engine's error sink is kept in `reported`. Given a database (a restart),
// the engine starts on it with a fresh store and seeds nothing.

export type EngineHarness = {
  readonly h: Harness;
  readonly server: FakeServer;
  readonly session: FakeSession;
  readonly engine: SyncEngine;
  readonly goOnline: () => Promise<void>;
  readonly reported: { kind: SyncErrorKind; detail: string }[];
};

export type EngineHarnessOptions = {
  readonly install?: InstallInfo;
  /** A database an earlier engine used (a restart). */
  readonly db?: LocalDb;
  readonly session?: FakeSession;
  /** Another gateway than the fake server's (a client whose requests never answer). */
  readonly gateway?: SyncGateway;
};

export const createEngineHarness = ({
  install = TEST_INSTALL,
  db,
  session = fakeSession(),
  gateway,
}: EngineHarnessOptions = {}): EngineHarness => {
  const h = createHarness(db);
  const server = createFakeServer();
  if (db === undefined) writeRowChanges(h.db, seedChanges({ user_settings: [makeSettings()] }));
  const reported: EngineHarness['reported'] = [];
  let setOnline: (online: boolean) => void = () => undefined;
  const engine = startSyncEngine({
    db: h.db,
    store: h.store,
    toasts: h.toasts,
    userId: TEST_ID.User,
    deviceId: TEST_ID.Device,
    clock: fixedClock(),
    gateway:
      gateway ??
      fakeGateway(server, () =>
        Promise.resolve(session.state === SESSION_STATE.Active ? FAKE_ACCESS_TOKEN : null),
      ),
    install,
    session,
    watchNetwork: (onChange) => {
      setOnline = onChange;
      return () => undefined;
    },
    watchForeground: () => () => undefined,
    timers: manualTimers(),
    reportSyncError: (kind, detail) => reported.push({ kind, detail }),
  });
  const goOnline = async () => {
    server.online = true;
    setOnline(true);
    await settle();
  };
  return { h, server, session, engine, goOnline, reported };
};

/** A camelCase row as the server's JSON (snake_case keys). */
export const asServerRow = (row: Readonly<Record<string, unknown>>): Record<string, unknown> =>
  Object.fromEntries(Object.entries(row).map(([key, value]) => [snakeOf(key), value]));
