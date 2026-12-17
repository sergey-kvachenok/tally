import { readFileSync } from 'node:fs';

import { PGlite, type Transaction } from '@electric-sql/pglite';
import { snakeOf } from '@tally/shared/model';

import { readMigrations } from '../schema/migration-blocks';

// Embedded PostgreSQL (PGlite) with stand-ins for what a Supabase project gives the migrations:
// the auth schema with auth.users and auth.uid(), the client roles and Supabase's default grants
// to them, so a missing revoke fails a test. The stand-ins are test-only and are not Supabase's
// real roles or defaults: what only the hosted project can show is listed in tests/README.md.

export const CLIENT_ROLE = { Anon: 'anon', Authenticated: 'authenticated' } as const;
export type ClientRole = (typeof CLIENT_ROLE)[keyof typeof CLIENT_ROLE];
export const CLIENT_ROLES: readonly ClientRole[] = Object.values(CLIENT_ROLE);

/** The claim auth.uid() reads: the signed-in user of a request. */
const JWT_SUB_SETTING = 'request.jwt.claim.sub';
const ROLES = CLIENT_ROLES.join(', ');

const SUPABASE_STAND_INS = `
create schema auth;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(pg_catalog.current_setting('${JWT_SUB_SETTING}', true), '')::uuid
$$;
${CLIENT_ROLES.map((role) => `create role ${role} nologin;`).join('\n')}
grant usage on schema public, auth to ${ROLES};
alter default privileges in schema public grant all on tables to ${ROLES};
alter default privileges in schema public grant all on sequences to ${ROLES};
alter default privileges in schema public grant all on functions to ${ROLES};
`;

export type Row = Record<string, unknown>;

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
    const pg = new PGlite();
    await pg.exec(SUPABASE_STAND_INS);
    for (const migration of readMigrations()) await pg.exec(migration.text);
    return new SchemaDb(pg);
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
