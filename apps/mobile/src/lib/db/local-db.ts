// The synchronous SQLite surface the db layer needs. The app adapts expo-sqlite to it
// (open-local-db.ts), tests adapt node:sqlite (testing/node-local-db.ts); nothing else
// talks to a driver. Appliers read synchronously, so the whole surface is synchronous.

export type SqlValue = string | number | null;
export type SqlRow = Readonly<Record<string, SqlValue>>;

/** The primitives an adapter supplies; transaction() is built on them once. */
export type LocalDbDriver = {
  all(sql: string, params?: readonly SqlValue[]): readonly SqlRow[];
  run(sql: string, params?: readonly SqlValue[]): void;
  /** One statement without values. */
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
 * SQLite itself rolled the whole transaction back, or a level could not be taken back, the transaction is
 * over: every later statement of it is refused, its end too, so nothing of it is written, neither alone,
 * outside the transaction its caller believes in, nor with the level that was to go.
 */
export const withTransactions = (driver: LocalDbDriver): LocalDb => {
  let depth = 0;
  /** What ended the transaction under its caller, whatever was thrown; while there is one nothing runs. */
  let ended: { readonly by: unknown } | null = null;
  /** Once the caller has left the transaction that is over: takes back what is still open of it. */
  const leaveEnded = (): void => {
    if (ended === null || depth > 0) return;
    if (driver.inTransaction()) driver.exec('ROLLBACK');
    ended = null;
  };
  const during = <T>(statement: () => T): T => {
    leaveEnded();
    if (ended !== null) throw new Error('its transaction was rolled back', { cause: ended.by });
    try {
      return statement();
    } catch (error) {
      if (depth > 0 && !driver.inTransaction()) ended = { by: error };
      throw error;
    }
  };
  const exec = (sql: string): void => {
    during(() => {
      driver.exec(sql);
    });
  };
  /** Takes the level back; when even that fails, the whole transaction is over. */
  const rollBack = (name: string, error: unknown): void => {
    if (!driver.inTransaction()) return;
    try {
      driver.exec(`ROLLBACK TO ${name}`);
      driver.exec(`RELEASE ${name}`);
    } catch {
      ended = { by: error };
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
      }
    },
  };
};
