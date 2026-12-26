import { type LocalDb, type LocalDbDriver, withTransactions } from './local-db';

/**
 * What every connection needs, the tests' too: transactions, and the references enforced, which SQLite
 * leaves off on each new one. It ignores the switch inside a transaction, so the answer is read back.
 */
export const connected = (driver: LocalDbDriver): LocalDb => {
  driver.exec('PRAGMA foreign_keys = ON');
  if (driver.all('PRAGMA foreign_keys')[0]?.foreign_keys !== 1) {
    throw new Error('SQLite does not enforce the references');
  }
  return withTransactions(driver);
};
