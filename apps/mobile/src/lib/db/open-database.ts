import { closeDriver, connected } from './connect';
import { DATABASE_REFUSAL, DatabaseRefused } from './database-refused';
import type { LocalDb, LocalDbDriver } from './local-db';
import { migrateLocalDb, versionOf } from './migrate';
import { LATEST_VERSION } from './migrations';

// The one way a database is opened: that of the app (open-local-db.ts) and those of the tests. Nothing is
// written to it before it is known to be whole and not newer than the app
// (decisions/local-data.md, "Opening").

/** Where a database is: its files, and the way to it through a driver. */
export type DatabaseSource = {
  /** The bytes of the database and of its write-ahead journal; 0: missing or empty. */
  readonly sizes: () => { readonly main: number; readonly journal: number };
  readonly connect: () => LocalDbDriver;
};

/** What the check answers of a database in which it found nothing. */
const INTACT = 'ok';

const refuseUnlessReadable = (db: LocalDb): void => {
  const version = versionOf(db);
  if (version > LATEST_VERSION) {
    throw new DatabaseRefused(
      DATABASE_REFUSAL.Newer,
      `version ${String(version)}, the app knows ${String(LATEST_VERSION)}`,
    );
  }
  // Without it a file with a broken page inside opens as a sound one. It sees neither a reference to
  // nothing nor a wrong value.
  const found = db.all('PRAGMA quick_check(1)')[0]?.quick_check;
  if (found !== INTACT) {
    throw new DatabaseRefused(DATABASE_REFUSAL.Damaged, 'the check found something', found);
  }
};

/** Opens a database and brings it to the version of the app; one it does not open is closed again. */
export const openDatabase = (
  { sizes, connect }: DatabaseSource,
  onDamaged?: (refused: DatabaseRefused) => void,
): LocalDb => {
  const { main, journal } = sizes();
  // SQLite would delete a journal without its database, and the last changes are in it.
  if (main === 0 && journal > 0) {
    throw new DatabaseRefused(DATABASE_REFUSAL.Damaged, 'its journal is there without it');
  }
  const driver = connect();
  try {
    const db = connected(driver, onDamaged);
    refuseUnlessReadable(db);
    db.exec('PRAGMA journal_mode = WAL');
    migrateLocalDb(db);
    return db;
  } catch (error) {
    closeAfter(driver, error);
    throw error;
  }
};

/** Closes what could not be used; the failure that came first is the one that is said. */
const closeAfter = (driver: LocalDbDriver, first: unknown): void => {
  try {
    closeDriver(driver);
  } catch (error) {
    if (first instanceof Error) first.cause ??= error;
  }
};
