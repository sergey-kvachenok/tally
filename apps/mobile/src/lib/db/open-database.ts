import { reportError } from '../errors/error-sink';
import { checkDatabase, type DatabaseSource } from './check-database';
import { closeDriver, connected } from './connect';
import type { DatabaseRefused } from './database-refused';
import type { LocalDb, LocalDbDriver } from './local-db';
import { migrateLocalDb } from './migrate';

// The one way a database is opened: that of the app (open-local-db.ts) and those of the tests. Nothing is
// written to it before it is known to be whole and not newer than the app
// (decisions/local-data.md, "Opening").

/** Opens a database and brings it to the version of the app; one it does not open is closed again. */
export const openDatabase = (
  source: DatabaseSource,
  onDamaged?: (refused: DatabaseRefused) => void,
): LocalDb => {
  checkDatabase(source, reportError);
  const driver = source.connect();
  try {
    const db = connected(driver, onDamaged);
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
