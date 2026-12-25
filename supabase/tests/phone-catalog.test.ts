import source from '@tally/shared/catalog.json';
import { COMMAND_KIND, COMMAND_SOURCE } from '@tally/shared/commands';
import { NO_CATALOG_EDITS } from '@tally/shared/model';
import { fixedClock, JUMP_ROPE, makeCatalog, PLANK, SQUAT, TEST_ID } from '@tally/shared/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { storedCatalog } from '../../apps/mobile/src/lib/db/testing/stored-catalog';
import { snapshotLocalDb } from '../../apps/mobile/src/lib/db/testing/snapshot';
import { catalogLoadSql } from '../seed/catalog-load';
import { SchemaDb } from './harness';
import { cleanInstall, type Phone, startApp } from './phone';

// The catalog from the loader to the phone (acceptance 6a): the production runtime over node:sqlite
// against the replayed migrations and the loader's own SQL. How a single answer is taken:
// apps/mobile/src/lib/sync/catalog-fetch.test.ts.

const RETIRED_PLANK = { ...PLANK, isRetired: true };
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
    await load(makeCatalog(3, RENAMED, RETIRED_PLANK, JUMP_ROPE));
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
    startApp(parts, makeCatalog(4, SQUAT, PLANK, { ...JUMP_ROPE, isRetired: true }));
    expect(storedCatalog(again.local)).toMatchObject({
      squat: { version: 4, ru: 'Присед' },
      plank: { version: 4, isRetired: false },
      'jump-rope': { version: 4, isRetired: true },
    });
  });

  it('names a retired exercise the user edited, on that phone and on one that starts with it', async () => {
    const later = makeCatalog(2, SQUAT, RETIRED_PLANK);
    const plank = { version: 2, isRetired: true, ru: 'Планка', synonyms: ['планка на локтях'] };
    const edits = {
      ...NO_CATALOG_EDITS,
      id: TEST_ID.ExerciseEdits,
      exerciseSlug: 'plank',
      note: 'На мате',
      sets: [],
    };
    const source = COMMAND_SOURCE.Ui;
    const save = { kind: COMMAND_KIND.SaveCatalogExercise, payload: edits, source };
    const reset = {
      kind: COMMAND_KIND.ResetCatalogExercise,
      payload: { exerciseSlug: 'plank' },
      source,
    };
    const parts = cleanInstall(db, fixedClock());
    parts.server.setOnline(false);
    startApp(parts, makeCatalog(1, SQUAT, PLANK)).runtime.dispatch(save);
    const updated = startApp(parts, later);
    const fresh = cleanInstall(db, fixedClock());
    fresh.server.setOnline(false);
    const installed = startApp(fresh, later);
    expect(installed.runtime.dispatch(save)).toMatchObject({ ok: true });
    for (const phone of [updated, installed]) {
      expect(storedCatalog(phone.local).plank).toEqual(plank);
      expect(phone.local.all('SELECT exercise_slug, note FROM exercise_edits')).toEqual([
        { exercise_slug: 'plank', note: 'На мате' },
      ]);
      expect(phone.runtime.dispatch(reset)).toMatchObject({ ok: true });
      expect(phone.toasts.getState().current).toMatchObject({
        message: { params: { name: 'Планка' } },
      });
      // Nothing was asked of the server; it gives a phone of this version nothing more either.
      expect(phone.server.requests).toEqual([]);
    }
    await load(makeCatalog(1, SQUAT, PLANK));
    await load(later);
    installed.server.setOnline(true);
    await open(installed);
    expect(storedCatalog(installed.local).plank).toEqual(plank);
    expect(
      await db.admin(`select e.is_retired, n.name from public.catalog_exercises e
        join public.catalog_exercise_names n on n.exercise_slug = e.slug
        where e.slug = 'plank' and n.locale = 'ru'`),
    ).toEqual([{ is_retired: true, name: 'Планка' }]);
  });
});
