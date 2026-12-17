import { COMMAND_KIND, COMMAND_SOURCE } from '@tally/shared/commands';
import { COMMAND_RESULT, TABLE_NAME } from '@tally/shared/model';
import { makeSettings, TEST_ID, testIsoAt } from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { deferRow, readDeferredRows } from '../db/pull-deferred';
import { openMigratedNodeDb } from '../db/testing/node-local-db';
import { retryDeferred } from './retry-deferred';
import { SYNC_ERROR_KIND } from './report-sync-error';
import { asServerRow, createEngineHarness } from './testing/engine-harness';
import { createFakeServer } from './testing/fakes';
import { fakeGateway } from './testing/fake-gateway';

const T = TABLE_NAME.UserSettings;

const serverCopy = (defaultRestSec: number) =>
  asServerRow({
    ...makeSettings({ defaultRestSec }),
    updatedAt: testIsoAt(5),
    clientTs: testIsoAt(5),
  });

describe('deferred server rows', () => {
  it('a server row held by a change made during the pull is written after it is confirmed', async () => {
    const { h, server, engine, goOnline } = createEngineHarness();
    server.rows.user_settings = [serverCopy(150)];
    server.afterPage = (scope) => {
      // The user changes a setting while the pull waits for the network.
      if (scope === T && h.db.all('select 1 from outbox').length === 0) {
        h.dispatch({
          kind: COMMAND_KIND.UpdateSettings,
          source: COMMAND_SOURCE.Ui,
          payload: { soundEnabled: false },
        });
      }
    };
    await goOnline();
    expect(readDeferredRows(h.db).map((r) => r.id)).toEqual([TEST_ID.User]);
    server.afterPage = () => undefined;
    server.answer = (c) => ({ commandId: c.commandId, result: COMMAND_RESULT.Applied });
    await engine.refresh();
    expect(readDeferredRows(h.db)).toEqual([]);
    expect(h.db.all('select default_rest_sec from user_settings')).toEqual([
      { default_rest_sec: 150 },
    ]);
  });

  it('an unreadable deferred copy is reported once and counts as not written', async () => {
    const db = openMigratedNodeDb();
    deferRow(db, { table: T, id: TEST_ID.User, clientTs: testIsoAt(5) });
    const server = createFakeServer();
    server.online = true;
    server.rows.user_settings = [{ user_id: TEST_ID.User, updated_at: testIsoAt(5) }];
    const reported: string[] = [];
    const deps = {
      db,
      selectByIds: fakeGateway(server).selectByIds,
      report: (kind: string) => reported.push(kind),
    };
    expect(await retryDeferred(deps)).toEqual({ ok: true, written: 0 });
    expect(await retryDeferred(deps)).toEqual({ ok: true, written: 0 });
    expect(reported).toEqual([SYNC_ERROR_KIND.UnreadableRow]);
    server.rows.user_settings = [serverCopy(120)];
    expect(await retryDeferred(deps)).toEqual({ ok: true, written: 1 });
    expect(readDeferredRows(db)).toEqual([]);
  });
});
