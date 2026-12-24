import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { CLIENT_ROLE, CLIENT_ROLES } from './client-roles';
import { projectMajorVersion } from './project-config';
import { sqlLiteral } from './sql-text';

// What the SQL checks of supabase/checks must answer after every migration: the one list of the
// checks and of their expected rows. Two runners read it: the schema tests on the replayed database
// (tests/security-checks.test.ts) and scripts/check-deployed-security.mjs on a real Supabase
// database, which the deploy workflow runs after the migrations. Every column a check answers is
// text, so both read the same values.

export type CheckRow = Readonly<Record<string, string>>;

export type SecurityCheck = {
  /** The file of supabase/checks that holds the one query. */
  readonly file: string;
  readonly title: string;
  /** The exact rows, in any order; null: the rows are recorded, not judged. */
  readonly expected: readonly CheckRow[] | null;
};

/** The entry points clients call (decisions/data-model.md, "Function grants are explicit"). */
const ENTRY_POINTS = ['apply_commands(jsonb)', 'register_device(uuid,jsonb)'] as const;

/** The tables clients read (decisions/data-model.md, "One write path"). */
const READ_TABLES = [
  'user_settings',
  'own_groups',
  'group_places',
  'archived_groups',
  'exercises',
  'exercise_sets',
  'exercise_edits',
  'exercise_edit_sets',
  'archived_exercises',
  'workouts',
  'workout_exercises',
  'workout_sets',
  'catalog_exercises',
  'catalog_exercise_names',
  'catalog_exercise_synonyms',
] as const;

export const SECURITY_CHECKS: readonly SecurityCheck[] = [
  {
    file: 'client-default-privileges.sql',
    title: 'default privileges give clients nothing on later objects',
    expected: [],
  },
  {
    file: 'client-privileges.sql',
    title: 'clients hold exactly the write path, the registration and the reads',
    expected: [
      ...ENTRY_POINTS.map((object) => ({
        kind: 'function',
        object,
        role: CLIENT_ROLE.Authenticated,
        privilege: 'EXECUTE',
      })),
      ...READ_TABLES.map((object) => ({
        kind: 'table',
        object,
        role: CLIENT_ROLE.Authenticated,
        privilege: 'SELECT',
      })),
    ],
  },
  {
    file: 'relations-not-owned-by-postgres.sql',
    title: 'postgres owns every table and view',
    expected: [],
  },
  {
    file: 'server-major-version.sql',
    title: 'the server runs the major version of config.toml',
    expected: [{ major_version: String(projectMajorVersion()) }],
  },
  {
    file: 'tables-without-rls.sql',
    title: 'every table has row-level security',
    expected: [],
  },
  {
    file: 'functions-without-pinned-search-path.sql',
    title: 'every function pins its search_path',
    expected: [],
  },
  {
    file: 'security-definer-functions.sql',
    title: 'only the entry points run with their owner rights',
    expected: ENTRY_POINTS.map((name) => ({ function_name: name })),
  },
  {
    file: 'client-role-attributes.sql',
    title: 'client roles neither log in nor bypass row-level security, and are no superusers',
    expected: CLIENT_ROLES.map((role) => ({
      role,
      can_login: 'false',
      bypasses_rls: 'false',
      is_superuser: 'false',
    })),
  },
  {
    file: 'client-role-inheritance.sql',
    title: 'whether client roles inherit',
    expected: null,
  },
];

export const SECURITY_CHECKS_DIR = fileURLToPath(new URL('../checks/', import.meta.url));

/** What a check file writes in place of the client roles, so that none of them lists the roles. */
const CLIENT_ROLES_MARK = ':client_roles';

/** The SQL of a check, the client roles (client-roles.ts) filled in: what both runners run. */
export const securityCheckSql = ({ file }: SecurityCheck): string =>
  readFileSync(join(SECURITY_CHECKS_DIR, file), 'utf8').replaceAll(
    CLIENT_ROLES_MARK,
    CLIENT_ROLES.map(sqlLiteral).join(', '),
  );

export type CheckDifference = {
  readonly missing: readonly CheckRow[];
  readonly unexpected: readonly CheckRow[];
};

/** A row as text that does not depend on the order of its columns. */
const keyOf = (row: CheckRow): string =>
  JSON.stringify(Object.entries(row).sort(([a], [b]) => (a < b ? -1 : 1)));

/** The rows left once each of the others has taken away one equal to it. */
const without = (rows: readonly CheckRow[], others: readonly CheckRow[]): CheckRow[] => {
  const taken = others.map(keyOf);
  return rows.filter((row) => {
    const index = taken.indexOf(keyOf(row));
    if (index !== -1) taken.splice(index, 1);
    return index === -1;
  });
};

/**
 * How the rows a check answered differ from the expected ones. How often a row comes counts, its
 * place does not: the order follows the collation of the database. A recorded check never differs.
 */
export const checkDifference = (
  { expected }: SecurityCheck,
  rows: readonly CheckRow[],
): CheckDifference =>
  expected === null
    ? { missing: [], unexpected: [] }
    : { missing: without(expected, rows), unexpected: without(rows, expected) };
