// The synchronous SQLite surface the db layer needs. The app adapts expo-sqlite to it
// (open-local-db.ts), tests adapt node:sqlite (testing/node-local-db.ts); nothing else
// talks to a driver. Appliers read synchronously, so the whole surface is synchronous.

export type SqlValue = string | number | null;
export type SqlRow = Readonly<Record<string, SqlValue>>;

/** The primitives an adapter supplies; transaction() is built on them once. */
export type LocalDbDriver = {
  all(sql: string, params?: readonly SqlValue[]): readonly SqlRow[];
  run(sql: string, params?: readonly SqlValue[]): void;
  exec(sql: string): void;
  /** Whether a transaction is open: SQLite closes it by itself on some failures (a full disk). */
  inTransaction(): boolean;
  /** SQLite's result code of a failure of this driver; null: the failure is not SQLite's. */
  codeOf(error: unknown): number | null;
  close(): void;
};

export type LocalDb = LocalDbDriver & {
  /** Runs fn atomically; nests through savepoints, rolls back and rethrows on error. */
  transaction<T>(fn: () => T): T;
};

/**
 * Adds nestable transactions (SAVEPOINT per level) to a driver. What failed first is what is thrown. When
 * SQLite itself rolled the whole transaction back, every later statement of it is refused: alone it would
 * be written for good, outside the transaction its caller believes in.
 */
export const withTransactions = (driver: LocalDbDriver): LocalDb => {
  let depth = 0;
  /** The failure that ended the transaction under its caller; while it is set nothing runs. */
  let ended: unknown = null;
  const during = <T>(statement: () => T): T => {
    if (ended !== null) throw new Error('its transaction was rolled back', { cause: ended });
    try {
      return statement();
    } catch (error) {
      if (depth > 0 && !driver.inTransaction()) ended = error;
      throw error;
    }
  };
  const exec = (sql: string): void => {
    during(() => {
      driver.exec(sql);
    });
  };
  /** Takes the level back. When even that fails, what is open stays uncommitted: nothing runs after it. */
  const rollBack = (name: string, error: unknown): void => {
    if (!driver.inTransaction()) return;
    try {
      driver.exec(`ROLLBACK TO ${name}`);
      driver.exec(`RELEASE ${name}`);
    } catch {
      ended = error;
    }
  };
  return {
    ...driver,
    all: (sql, params) => during(() => driver.all(sql, params)),
    run: (sql, params) => {
      during(() => {
        driver.run(sql, params);
      });
    },
    exec,
    transaction: <T>(fn: () => T): T => {
      const name = `tx_${depth}`;
      exec(`SAVEPOINT ${name}`);
      depth += 1;
      try {
        const result = fn();
        exec(`RELEASE ${name}`);
        return result;
      } catch (error) {
        rollBack(name, error);
        throw error;
      } finally {
        // Exactly once per level, whatever failed: a failed RELEASE must not unwind it twice.
        depth -= 1;
        if (depth === 0 && !driver.inTransaction()) ended = null;
      }
    },
  };
};
