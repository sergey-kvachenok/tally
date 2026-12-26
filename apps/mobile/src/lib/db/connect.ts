import { DATABASE_REFUSAL, DatabaseRefused } from './database-refused';
import { type LocalDb, type LocalDbDriver, withTransactions } from './local-db';

/** The result codes by which SQLite says that the file is broken, or is no database. */
const DAMAGE_CODES: readonly number[] = [11, 26];
/** An extended result code has the primary one in its low byte. */
const PRIMARY_CODE = 0xff;

const isDamage = (code: number | null): boolean =>
  code !== null && DAMAGE_CODES.includes(code & PRIMARY_CODE);

/** The driver with SQLite's word that the file is broken said as a DatabaseRefused; nothing runs after it. */
const watched = (
  driver: LocalDbDriver,
  onDamaged: (refused: DatabaseRefused) => void,
): LocalDbDriver => {
  let refused: DatabaseRefused | null = null;
  const watch = <T>(statement: () => T): T => {
    if (refused !== null) throw refused;
    try {
      return statement();
    } catch (error) {
      const code = driver.codeOf(error);
      if (!isDamage(code)) throw error;
      const detail = `SQLite could not read it, code ${String(code)}`;
      refused = new DatabaseRefused(DATABASE_REFUSAL.Damaged, detail, error);
      onDamaged(refused);
      throw refused;
    }
  };
  return {
    ...driver,
    all: (sql, params) => watch(() => driver.all(sql, params)),
    run: (sql, params) => {
      watch(() => {
        driver.run(sql, params);
      });
    },
    exec: (sql) => {
      watch(() => {
        driver.exec(sql);
      });
    },
  };
};

/** Closes a connection with nothing left open in it, which would keep the next one from writing. */
export const closeDriver = (driver: LocalDbDriver): void => {
  try {
    if (driver.inTransaction()) driver.exec('ROLLBACK');
  } finally {
    driver.close();
  }
};

/** Closes what could not be used; the failure that came first is the one that is said. */
export const closeAfter = (driver: LocalDbDriver, first: unknown): void => {
  try {
    closeDriver(driver);
  } catch (error) {
    if (first instanceof Error) first.cause ??= error;
  }
};

/**
 * What every connection needs, the tests' too: transactions, a file found broken said once and used no
 * more, and the references enforced, which SQLite leaves off on each new connection. It ignores that
 * switch inside a transaction, so the answer is read back.
 */
export const connected = (
  driver: LocalDbDriver,
  onDamaged: (refused: DatabaseRefused) => void = () => undefined,
): LocalDb => {
  const db = withTransactions({
    ...watched(driver, onDamaged),
    // Past the watch: a file found broken is closed too.
    close: () => {
      closeDriver(driver);
    },
  });
  db.exec('PRAGMA foreign_keys = ON');
  if (db.all('PRAGMA foreign_keys')[0]?.foreign_keys !== 1) {
    throw new Error('SQLite does not enforce the references');
  }
  return db;
};
