import { fixedClock, JUMP_ROPE, makeCatalog, PLANK, SQUAT } from '@tally/shared/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { storedCatalog } from '../../apps/mobile/src/lib/db/testing/stored-catalog';
import { snapshotLocalDb } from '../../apps/mobile/src/lib/db/testing/snapshot';
import source from '../seed/catalog.json';
import { catalogLoadSql } from '../seed/catalog-load';
import { SchemaDb } from './harness';
import { cleanInstall, type Phone, startApp } from './phone';

// The catalog from the loader to the phone (acceptance 6a): the production runtime over node:sqlite
// against the replayed migrations and the loader's own SQL. How a single answer is taken:
// apps/mobile/src/lib/sync/catalog-fetch.test.ts.

const RENAMED = { ...SQUAT, names: { ...SQUAT.names, ru: 'Приседания' } };

describe('the catalog on the phone', () => {
  let db: SchemaDb;
  beforeEach(async () => {
    db = await SchemaDb.create();
  });
  afterEach(async () => db.close());

  const load = (from: unknown) => db.adminScript(catalogLoadSql(from));
  /** The app comes to the foreground and does what it does then, the read of the catalog included. */
  const open = async (phone: Phone): Promise<void> => {
    const reads = () => phone.server.requests.filter((r) => r.includes('catalog_exercises')).length;
    const before = reads();
    phone.runtime.sync.resume();
    phone.timers.advance(0);
    // A timer pends for each request until it is answered.
    await vi.waitFor(() => {
      expect(reads()).toBe(before + 1);
      expect(phone.timers.pending()).toEqual([]);
    });
  };

  it('is whole after a first launch without a network', () => {
    const parts = cleanInstall(db, fixedClock());
    parts.server.setOnline(false);
    const { local, server } = startApp(parts);
    expect(server.requests).toEqual([]);
    const stored = storedCatalog(local);
    expect(Object.keys(stored).sort()).toEqual(source.exercises.map((e) => e.slug).sort());
    expect(stored.running).toEqual({
      version: source.catalogVersion,
      isRetired: false,
      ru: 'Бег',
      synonyms: ['jogging', 'treadmill', 'bieg', 'bieżnia', 'беговая дорожка'],
    });
  });

  it('takes a change of the server without an app update, and keeps it over a restart', async () => {
    const shipped = makeCatalog(1, SQUAT, PLANK);
    await load(shipped);
    const parts = cleanInstall(db, fixedClock());
    const phone = startApp(parts, shipped);
    await open(phone);
    const untouched = { version: 1, isRetired: false, ru: 'Планка' };
    expect(storedCatalog(phone.local)).toMatchObject({ squat: { ru: 'Присед' }, plank: untouched });

    await load(makeCatalog(2, RENAMED, PLANK, JUMP_ROPE));
    await open(phone);
    expect(storedCatalog(phone.local)).toMatchObject({
      squat: { version: 2, isRetired: false, ru: 'Приседания', synonyms: ["farmer's squat"] },
      plank: untouched,
      'jump-rope': { version: 2, isRetired: false, ru: 'Скакалка' },
    });
    await load(makeCatalog(3, RENAMED, JUMP_ROPE));
    await open(phone);
    expect(storedCatalog(phone.local)).toMatchObject({
      plank: { version: 3, isRetired: true, ru: 'Планка', synonyms: ['планка на локтях'] },
    });
    expect(phone.reported).toEqual([]);

    // The app killed and opened again ships the first catalog still.
    const before = snapshotLocalDb(phone.local);
    const again = startApp(parts, shipped);
    expect(snapshotLocalDb(again.local)).toEqual(before);
    // An updated app ships a newer one.
    startApp(parts, makeCatalog(4, SQUAT, PLANK));
    expect(storedCatalog(again.local)).toMatchObject({
      squat: { version: 4, ru: 'Присед' },
      plank: { version: 4, isRetired: false },
      'jump-rope': { isRetired: true },
    });
  });
});
