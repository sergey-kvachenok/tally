import { readFileSync } from 'node:fs';

import type { PGlite, Transaction } from '@electric-sql/pglite';
import { snakeOf, TABLE_NAME } from '@tally/shared/model';

import { CLIENT_ROLE, CLIENT_ROLES, type ClientRole } from '../schema/client-roles';
import { JWT_SUB_SETTING, replayedDatabase } from '../schema/replayed-database';
import { SERVER_SCHEMA } from '../schema/server-schema';

// The replayed database (schema/replayed-database.ts) with the calls the schema tests make: as
// the migration role, and as a client in a transaction.

export { CLIENT_ROLE, CLIENT_ROLES };

export type Row = Record<string, unknown>;

/** The SQLSTATE codes the schema tests expect, by PostgreSQL's names for them. */
export const SQLSTATE = {
  InsufficientPrivilege: '42501',
  NullValueNotAllowed: '22004',
  InvalidParameterValue: '22023',
  ForeignKeyViolation: '23503',
  QueryCanceled: '57014',
} as const;

/** The settings table as the tests name it. */
export const SETTINGS_TABLE = `${SERVER_SCHEMA}.${TABLE_NAME.UserSettings}`;

/** SQLSTATE classes of data the schema refuses: data exceptions and integrity violations. */
const DATA_REFUSAL_CLASSES: ReadonlySet<string> = new Set(['22', '23']);
const SQLSTATE_CLASS_LENGTH = 2;

/** The SQLSTATE of a database error, or '' for anything else. */
export const sqlStateOf = (error: unknown): string => {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === 'string' ? code : '';
};

/** An insert of a camelCase row, its columns named by the spelling rule. */
const insertOf = (table: string, row: Row): { sql: string; params: unknown[] } => {
  const entries = Object.entries(row);
  const columns = entries.map(([field]) => snakeOf(field)).join(', ');
  const values = entries.map((_entry, index) => `$${String(index + 1)}`).join(', ');
  return {
    sql: `insert into ${table} (${columns}) values (${values})`,
    params: entries.map(([, value]) => value),
  };
};

/** The caller of a client request: its role and its signed-in user, or none. */
export type Caller = { readonly role: ClientRole; readonly userId: string | null };

export class SchemaDb {
  private constructor(private readonly pg: PGlite) {}

  /** A fresh database with every migration applied in the order the Supabase CLI applies them. */
  static async create(): Promise<SchemaDb> {
    return new SchemaDb(await replayedDatabase());
  }

  /** Runs a SQL file as the migration role; the rows of the one statement in it that returns any. */
  async adminFile(path: string): Promise<Row[]> {
    const results = await this.pg.exec(readFileSync(path, 'utf8'));
    const queries = results.filter((result) => result.fields.length > 0);
    if (queries.length !== 1) throw new Error(`${path} has ${String(queries.length)} queries; one`);
    return queries[0]?.rows ?? [];
  }

  /** Runs as the migration role, which owns every object (no RLS). */
  async admin(sql: string, params: unknown[] = []): Promise<Row[]> {
    return (await this.pg.query<Row>(sql, params)).rows;
  }

  /** Inserts a camelCase row into a table as the migration role. */
  async insert(table: string, row: Row): Promise<void> {
    const { sql, params } = insertOf(table, row);
    await this.admin(sql, params);
  }

  /**
   * Whether the table takes the camelCase row; the insert is rolled back. A refusal for its data
   * (SQLSTATE classes 22 and 23) is false; any other error is thrown.
   */
  async accepts(table: string, row: Row): Promise<boolean> {
    const { sql, params } = insertOf(table, row);
    try {
      await this.pg.transaction(async (tx: Transaction) => {
        await tx.query(sql, params);
        await tx.rollback();
      });
      return true;
    } catch (error) {
      if (DATA_REFUSAL_CLASSES.has(sqlStateOf(error).slice(0, SQLSTATE_CLASS_LENGTH))) return false;
      throw error;
    }
  }

  /** Runs one statement as a client and rolls its transaction back. */
  async asClient(caller: Caller, sql: string, params: unknown[] = []): Promise<Row[]> {
    return this.inClientTransaction(caller, sql, params, false);
  }

  /** Runs one statement as a client and commits it, as a request through the Data API does. */
  async commitAs(caller: Caller, sql: string, params: unknown[] = []): Promise<Row[]> {
    return this.inClientTransaction(caller, sql, params, true);
  }

  private async inClientTransaction(
    caller: Caller,
    sql: string,
    params: unknown[],
    commits: boolean,
  ): Promise<Row[]> {
    return this.pg.transaction(async (tx: Transaction) => {
      await tx.exec(`set local role ${caller.role}`);
      await tx.query('select pg_catalog.set_config($1, $2, true)', [
        JWT_SUB_SETTING,
        caller.userId ?? '',
      ]);
      const { rows } = await tx.query<Row>(sql, params);
      if (!commits) await tx.rollback();
      return rows;
    });
  }

  async close(): Promise<void> {
    await this.pg.close();
  }
}
