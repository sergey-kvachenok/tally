// Embedded Postgres (PGlite) with the pieces of a Supabase project the migrations rely on:
// the auth schema, auth.uid(), the anon / authenticated roles. Migrations are applied from
// supabase/migrations in file order, exactly as `supabase db push` would.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';

export const MIGRATIONS_DIR = join(import.meta.dirname, '..', 'migrations');
export const SEED_DIR = join(import.meta.dirname, '..', 'seed');

const JWT_SUB_SETTING = 'request.jwt.claim.sub';
const AUTHENTICATED_ROLE = 'authenticated';

const SUPABASE_STUBS = `
create schema auth;
create table auth.users (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now()
);
create table auth.identities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  provider text not null,
  created_at timestamptz not null default now()
);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('${JWT_SUB_SETTING}', true), '')::uuid
$$;
create role anon nologin;
create role ${AUTHENTICATED_ROLE} nologin;
-- Supabase's defaults: every object the migration role creates in public is granted to the
-- API roles; migrations must revoke what clients may not do (0021 functions, 0053 tables).
alter default privileges in schema public grant all on tables to anon, ${AUTHENTICATED_ROLE};
alter default privileges in schema public grant all on sequences to anon, ${AUTHENTICATED_ROLE};
alter default privileges in schema public grant all on functions to anon, ${AUTHENTICATED_ROLE};
`;

export const migrationFiles = (): string[] =>
  readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith('.sql'))
    .sort();

export type Row = Record<string, unknown>;

/** One entry of the apply_commands answer (0020). */
export type CommandResult = {
  commandId: unknown;
  result: 'applied' | 'refused';
  refusalReason?: string;
  duplicate?: true;
};
export type ApplyBatchResult = { results: CommandResult[] };

export class SchemaDb {
  private constructor(readonly pg: PGlite) {}

  static async create(): Promise<SchemaDb> {
    const pg = new PGlite({ extensions: { pgcrypto } });
    await pg.exec('create extension if not exists pgcrypto;');
    await pg.exec(SUPABASE_STUBS);
    const db = new SchemaDb(pg);
    for (const file of migrationFiles()) await db.applyFile(join(MIGRATIONS_DIR, file));
    return db;
  }

  async applyFile(path: string): Promise<void> {
    await this.pg.exec(readFileSync(path, 'utf8'));
  }

  /** Runs as the database owner: no RLS. */
  async admin<T extends Row = Row>(sql: string, params: unknown[] = []): Promise<T[]> {
    await this.pg.exec('reset role;');
    const result = await this.pg.query<T>(sql, params);
    return result.rows;
  }

  /** Runs as the signed-in user through PostgREST's role: RLS applies. */
  async as<T extends Row = Row>(userId: string, sql: string, params: unknown[] = []): Promise<T[]> {
    await this.pg.exec(
      `set role ${AUTHENTICATED_ROLE}; select set_config('${JWT_SUB_SETTING}', '${userId}', false);`,
    );
    try {
      const result = await this.pg.query<T>(sql, params);
      return result.rows;
    } finally {
      await this.pg.exec(`reset role; select set_config('${JWT_SUB_SETTING}', '', false);`);
    }
  }

  /** Calls the apply_commands RPC as the signed-in user, as the Edge Function does. */
  async applyCommands(userId: string, commands: readonly unknown[]): Promise<ApplyBatchResult> {
    const rows = await this.as<{ r: ApplyBatchResult }>(
      userId,
      'select public.apply_commands($1::jsonb) as r',
      [JSON.stringify(commands)],
    );
    const [row] = rows;
    if (row === undefined) throw new Error('apply_commands returned no row');
    return row.r;
  }

  /** Inserts an auth user; the trigger of 0001 creates profile and settings. */
  async createUser(id: string, provider = 'anonymous'): Promise<string> {
    await this.admin('insert into auth.users (id) values ($1)', [id]);
    await this.admin('insert into auth.identities (user_id, provider) values ($1, $2)', [
      id,
      provider,
    ]);
    return id;
  }

  async close(): Promise<void> {
    await this.pg.close();
  }
}
