import type { CatalogSeed, TableName } from '@tally/shared/model';

import { readCatalog, storeShippedCatalog } from '@/lib/db/catalog-store';
import type { LocalDb } from '@/lib/db/local-db';
import { createSqliteReadModel } from '@/lib/db/sqlite-read-model';
import { seedChanges } from '@/lib/db/testing/seed';
import { writeRowChanges } from '@/lib/db/write-row-changes';
import { INITIAL_APP_STATE } from '@/lib/store/app-state';
import { appStore } from '@/lib/store/app-store';
import { registerDispatcher } from '@/lib/store/dispatcher-registry';
import { registerHistory } from '@/lib/store/history-reader';
import { showCatalog, shownCatalogStore } from '@/lib/store/shown-catalog-store';
import { projectInto } from '@/lib/store/store-writes';
import { createHarness, openSettingsDb } from '@/lib/store/testing/harness';
import { toastStore } from '@/lib/store/toast-store';

// Tests only: the app's own stores over the real dispatcher and an in-memory SQLite, for screens.

export const startAppHarness = (catalog?: CatalogSeed, db: LocalDb = openSettingsDb()) => {
  const h = createHarness(db, appStore, toastStore);
  registerDispatcher(h.dispatch, h.gesture);
  registerHistory(createSqliteReadModel(h.db));
  if (catalog !== undefined) {
    storeShippedCatalog(h.db, catalog);
    showCatalog(shownCatalogStore, readCatalog(h.db));
  }
  const model = () => createSqliteReadModel(h.db);
  return {
    ...h,
    /** Writes the rows past the commands, and the store shows them. */
    seed: (rows: Parameters<typeof seedChanges>[0]) => {
      writeRowChanges(h.db, seedChanges(rows));
      projectInto(appStore, model());
    },
    rows: <T extends TableName>(table: T) => model().rows(table),
    stop: () => {
      registerDispatcher(null);
      registerHistory(null);
      appStore.setState(INITIAL_APP_STATE);
      shownCatalogStore.setState({ catalog: null });
      toastStore.setState({ current: null });
    },
  };
};
export type AppHarness = ReturnType<typeof startAppHarness>;
