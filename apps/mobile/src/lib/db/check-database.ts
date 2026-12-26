import { closeAfter, closeDriver, connected } from './connect';
import { DATABASE_REFUSAL, DatabaseRefused } from './database-refused';
import type { LocalDb, LocalDbDriver } from './local-db';
import { versionOf } from './migrate';
import { LATEST_VERSION } from './migrations';
import { ERROR_KIND } from '../errors/constants';
import type { ReportError } from '../errors/error-sink';

// Whether a database may be opened: it is whole and not newer than the app. What is refused stays byte for
// byte as it is (decisions/local-data.md, "Opening").

/** Where a database is: its files, and the way to it through a driver. */
export type DatabaseSource = {
  /** The bytes of the database and of its write-ahead journal; 0: missing or empty. */
  readonly sizes: () => { readonly main: number; readonly journal: number };
  readonly connect: () => LocalDbDriver;
  /** A copy of the database and its journal beside them; null: it is a new one in memory. */
  readonly copy: {
    readonly make: () => void;
    readonly connect: () => LocalDbDriver;
    /** Deletes it, whatever there is of it. */
    readonly drop: () => void;
  } | null;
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

const readAndClose = (driver: LocalDbDriver): void => {
  try {
    refuseUnlessReadable(connected(driver));
  } catch (error) {
    closeAfter(driver, error);
    throw error;
  }
  closeDriver(driver);
};

/** SQLite would delete a journal without its database, and the last changes are in it. */
const refuseLostDatabase = ({ main, journal }: ReturnType<DatabaseSource['sizes']>): void => {
  if (main === 0 && journal > 0) {
    throw new DatabaseRefused(DATABASE_REFUSAL.Damaged, 'its journal is there without it');
  }
};

/**
 * Throws a DatabaseRefused for a database whose connection may not be closed, while that one is open.
 * It is read through a second connection, which sees the whole journal as the open one does, and which
 * folds nothing when it closes, since it is not the last. A copy would not do: of a journal broken in the
 * middle a new reader sees only the beginning, and the open connection would fold all of it.
 */
export const checkOpenDatabase = ({ sizes, connect }: DatabaseSource): void => {
  refuseLostDatabase(sizes());
  readAndClose(connect());
};

/**
 * Throws a DatabaseRefused for a database that may not be opened. SQLite folds a journal into its database
 * when it closes it, a broken one too, so one with a journal is read as a copy. Without a copy, for
 * want of room say, the database itself is read: that the app starts matters more than the bytes of one that is refused.
 */
export const checkDatabase = (
  { sizes, connect, copy }: DatabaseSource,
  report: ReportError,
): void => {
  if (copy === null) return;
  const found = sizes();
  refuseLostDatabase(found);
  const drop = (): void => {
    try {
      copy.drop();
    } catch (error) {
      report(ERROR_KIND.Runtime, 'a copy of the database not deleted', error);
    }
  };
  // What a start that was cut short left.
  drop();
  if (found.journal === 0) {
    readAndClose(connect());
    return;
  }
  try {
    copy.make();
    readAndClose(copy.connect());
  } catch (error) {
    if (error instanceof DatabaseRefused) throw error;
    report(ERROR_KIND.Runtime, 'the database not checked as a copy', error);
    readAndClose(connect());
  } finally {
    drop();
  }
};
