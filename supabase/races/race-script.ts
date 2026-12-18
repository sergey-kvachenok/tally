import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { COMMAND_RESULT, type CommandOutcome, type SentCommand } from '@tally/shared/commands';
import { testIsoAt, testUuid } from '@tally/shared/testing';

import { readMigrations } from '../schema/migration-blocks';
import { projectMajorVersion } from '../schema/project-config';
import { CLIENT_ROLE } from '../schema/client-roles';
import { JWT_SUB_SETTING, SUPABASE_STAND_INS } from '../schema/replayed-database';
import { sqlLiteral } from '../schema/sql-text';
import { SQLSTATE } from '../tests/harness';
import { phoneSettingsRow, settingsCommand } from '../tests/write-path';

// The script the race check runs on a real PostgreSQL (supabase/races/README.md): the same
// Supabase stand-ins and migrations the schema tests replay, the accounts and commands built by
// the production factories, then the scenarios of races.sql.

export { projectMajorVersion };

/** The superuser and database of the race container: the runner's psql and dblink's sessions. */
export const RACE_DATABASE = { user: 'postgres', name: 'postgres' } as const;

const RACES_SQL = fileURLToPath(new URL('./races.sql', import.meta.url));

const account = (n: number) => testUuid(700 + n);
const device = (n: number) => testUuid(800 + n);
const SHARED_PHONE = testUuid(899);
/** R5's two commands: its probe trigger picks the second by its theme and checks the first's. */
const R5_THEME = { first: 'night', second: 'steel' } as const;
/** The phone's own settings row, as a registration sends it. */
const phoneRow = (userId: string, locale: 'ru' | 'pl' = 'ru') =>
  phoneSettingsRow(userId, { locale, clientTs: testIsoAt(0) });
/** The answer a batch gets when every command applies, as duplicates or not. */
const answered = (
  batch: readonly SentCommand[],
  duplicate: boolean,
): { readonly results: readonly CommandOutcome[] } => ({
  results: batch.map((command, index) => ({
    index,
    commandId: command.commandId,
    result: COMMAND_RESULT.Applied,
    refusalReason: null,
    duplicate,
  })),
});
const command = (
  n: number,
  userId: string,
  deviceId: string,
  at: number,
  patch: Parameters<typeof settingsCommand>[1],
) => settingsCommand(n, patch, { userId, deviceId, clientTs: testIsoAt(at) });

const inputs = (): Readonly<Record<string, unknown>> => {
  const r1 = [
    command(1001, account(1), device(1), 1, { theme: 'night' }),
    command(1002, account(1), device(1), 2, { weightUnit: 'lb' }),
  ];
  const r2First = [command(2001, account(2), device(2), 1, { theme: 'clay', weightUnit: 'lb' })];
  const r2Second = [command(2002, account(2), device(2), 2, { theme: 'steel' })];
  const r5 = [
    command(5001, account(5), device(5), 1, { theme: R5_THEME.first }),
    command(5002, account(5), device(5), 2, { theme: R5_THEME.second }),
  ];
  const r6Command = 6001;
  const r6A = [command(r6Command, account(6), SHARED_PHONE, 1, { theme: 'night' })];
  const r6B = [command(r6Command, account(7), SHARED_PHONE, 1, { theme: 'clay' })];
  const accounts = Object.fromEntries(
    [1, 2, 3, 4, 5, 6, 7].flatMap((n): [string, unknown][] => [
      [`u${String(n)}`, account(n)],
      [`u${String(n)}_device`, n >= 6 ? SHARED_PHONE : device(n)],
      [`u${String(n)}_settings`, phoneRow(account(n))],
    ]),
  );
  return {
    ...accounts,
    client_role: CLIENT_ROLE.Authenticated,
    jwt_sub_setting: JWT_SUB_SETTING,
    conninfo: `dbname=${RACE_DATABASE.name} user=${RACE_DATABASE.user}`,
    query_canceled: SQLSTATE.QueryCanceled,
    refused_arguments: [SQLSTATE.InvalidParameterValue, SQLSTATE.NullValueNotAllowed],
    r1_batch: r1,
    r1_applied: answered(r1, false),
    r1_duplicates: answered(r1, true),
    r2_first: r2First,
    r2_second: r2Second,
    r2_second_applied: answered(r2Second, false),
    r3_phone_a: testUuid(831),
    r3_phone_b: testUuid(832),
    r3_row_a: phoneRow(account(3), 'ru'),
    r3_row_b: phoneRow(account(3), 'pl'),
    r4_phone: testUuid(841),
    r4_row_a: phoneRow(account(4), 'ru'),
    r4_row_b: phoneRow(account(4), 'pl'),
    r5_batch: r5,
    r5_applied: answered(r5, false),
    r5_first_theme: R5_THEME.first,
    r5_second_theme: R5_THEME.second,
    r6_command: testUuid(r6Command),
    r6_batch_a: r6A,
    r6_batch_b: r6B,
    r6_applied: answered(r6B, false),
  };
};

const inputSql = (): string =>
  [
    'create schema races;',
    'create table races.input (name text primary key, value jsonb not null);',
    'insert into races.input (name, value) values',
    Object.entries(inputs())
      .map(([name, value]) => `  (${sqlLiteral(name)}, ${sqlLiteral(JSON.stringify(value))})`)
      .join(',\n') + ';',
  ].join('\n');

/** The whole script psql runs on an empty database. */
export const raceScript = (): string =>
  [
    '\\set ON_ERROR_STOP 1',
    SUPABASE_STAND_INS,
    ...readMigrations().map((migration) => migration.text),
    inputSql(),
    readFileSync(RACES_SQL, 'utf8'),
  ].join('\n');
