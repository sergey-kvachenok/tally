import { PGlite } from '@electric-sql/pglite';

import { readMigrations } from './migration-blocks';

// Every migration replayed on an embedded PostgreSQL (PGlite), the way the Supabase CLI applies
// them, over stand-ins for what a Supabase project gives the migrations: the auth schema with
// auth.users and auth.uid(), the client roles and Supabase's default grants to them, so a missing
// revoke shows. The stand-ins are not Supabase's real roles or defaults: what only the hosted
// project can show is listed in tests/README.md. The schema tests and the generator of the
// client's row-change metadata read the database this gives.

export const CLIENT_ROLE = { Anon: 'anon', Authenticated: 'authenticated' } as const;
export type ClientRole = (typeof CLIENT_ROLE)[keyof typeof CLIENT_ROLE];
export const CLIENT_ROLES: readonly ClientRole[] = Object.values(CLIENT_ROLE);

/** The claim auth.uid() reads: the signed-in user of a request. */
export const JWT_SUB_SETTING = 'request.jwt.claim.sub';
const ROLES = CLIENT_ROLES.join(', ');

/**
 * What a Supabase project gives the migrations, as stand-ins: the auth schema, the client roles and
 * their default grants. The schema tests (PGlite) and the races on a real PostgreSQL
 * (supabase/races) apply this one text before the migrations.
 */
export const SUPABASE_STAND_INS = `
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

/** A fresh database with every migration applied. */
export const replayedDatabase = async (): Promise<PGlite> => {
  const pg = new PGlite();
  await pg.exec(SUPABASE_STAND_INS);
  for (const migration of readMigrations()) await pg.exec(migration.text);
  return pg;
};
