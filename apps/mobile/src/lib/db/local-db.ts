// The synchronous SQLite surface the db layer needs. The app adapts expo-sqlite to it
// (open-local-db.ts), tests adapt node:sqlite (testing/node-local-db.ts); nothing else
// talks to a driver. Appliers read synchronously, so the whole surface is synchronous.

export type SqlValue = string | number | null;
export type SqlRow = Readonly<Record<string, SqlValue>>;

export type LocalDb = {
  all(sql: string, params?: readonly SqlValue[]): readonly SqlRow[];
  run(sql: string, params?: readonly SqlValue[]): void;
  exec(sql: string): void;
  /** Runs fn atomically; nests through savepoints, rolls back and rethrows on error. */
  transaction<T>(fn: () => T): T;
};

/** The driver primitives an adapter supplies; transaction() is built on them once. */
export type LocalDbDriver = Omit<LocalDb, 'transaction'>;

/** Adds nestable transactions (SAVEPOINT per level) to a driver. */
export const withTransactions = (driver: LocalDbDriver): LocalDb => {
  let depth = 0;
  return {
    ...driver,
    transaction: <T>(fn: () => T): T => {
      const name = `tx_${depth}`;
      driver.exec(`SAVEPOINT ${name}`);
      depth += 1;
      try {
        const result = fn();
        driver.exec(`RELEASE ${name}`);
        return result;
      } catch (error) {
        driver.exec(`ROLLBACK TO ${name}`);
        driver.exec(`RELEASE ${name}`);
        throw error;
      } finally {
        // Exactly once per level, whatever failed: a failed RELEASE must not unwind it twice.
        depth -= 1;
      }
    },
  };
};
