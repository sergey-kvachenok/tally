import {
  ADMIN_ACTION,
  BODY_WEIGHT_DECIMAL,
  COMMAND_RESULT,
  DISTANCE_M_DECIMAL,
  type DecimalColumn,
  DEVICE_PLATFORM,
  ENTITLEMENT_SOURCE,
  EQUIPMENT,
  EXERCISE_TYPE,
  FEATURES,
  FINISH_KIND,
  LOCALE,
  MUSCLE_GROUP,
  MUSCLE_ROLE,
  PHONE_ONLY_TABLES,
  ROUND_ITEM_STATUS,
  SET_STATUS,
  SET_TYPE,
  SET_TYPE_SOURCE,
  SET_WEIGHT_DECIMAL,
  TABLE_NAME,
  THEME_MODE,
  THEME_NAME,
  TRIAL_GRANTED_ON,
  UI_EVENT_KIND,
  USER_STATUS,
  VOICE_OUTCOME,
  VOICE_PATH,
  WEIGHT_UNIT,
  WORKOUT_EXERCISE_STATUS,
} from '@tally/shared/model';
import { COMMAND_PRIORITY, COMMAND_SOURCE, MAX_ENVELOPE_BYTES } from '@tally/shared/commands';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { SchemaDb } from './harness';

// Every text column with an "in (...)" check constraint must list exactly the values of the
// matching constant in packages/shared: the app's constants are the truth, SQL mirrors them.
const MIRRORS: readonly [table: string, column: string, values: Record<string, string>][] = [
  ['profiles', 'status', USER_STATUS],
  ['user_settings', 'display_unit', WEIGHT_UNIT],
  ['user_settings', 'locale', LOCALE],
  ['user_settings', 'theme', THEME_NAME],
  ['user_settings', 'theme_mode', THEME_MODE],
  ['devices', 'platform', DEVICE_PLATFORM],
  ['catalog_exercises', 'type', EXERCISE_TYPE],
  ['catalog_exercises', 'equipment', EQUIPMENT],
  ['catalog_exercise_muscles', 'muscle', MUSCLE_GROUP],
  ['catalog_exercise_muscles', 'role', MUSCLE_ROLE],
  ['user_exercises', 'type', EXERCISE_TYPE],
  ['user_exercises', 'equipment', EQUIPMENT],
  ['user_exercise_muscles', 'muscle', MUSCLE_GROUP],
  ['program_round_items', 'status', ROUND_ITEM_STATUS],
  ['workouts', 'finish_kind', FINISH_KIND],
  ['workout_exercises', 'status', WORKOUT_EXERCISE_STATUS],
  ['sets', 'set_type', SET_TYPE],
  ['sets', 'type_source', SET_TYPE_SOURCE],
  ['sets', 'status', SET_STATUS],
  ['command_log', 'source', COMMAND_SOURCE],
  ['command_log', 'priority', COMMAND_PRIORITY],
  ['command_log', 'result', COMMAND_RESULT],
  ['ui_events', 'kind', UI_EVENT_KIND],
  ['voice_turns', 'path', VOICE_PATH],
  ['voice_turns', 'outcome', VOICE_OUTCOME],
  ['trial_config', 'granted_on', TRIAL_GRANTED_ON],
  ['admin_actions', 'action', ADMIN_ACTION],
  ['entitlements', 'source', ENTITLEMENT_SOURCE],
];

let db: SchemaDb;
beforeAll(async () => {
  db = await SchemaDb.create();
});
afterAll(() => db.close());

/** Values listed in the check constraint(s) that mention the column, in the order written. */
const checkValues = async (table: string, column: string): Promise<string[]> => {
  const rows = await db.admin<{ def: string }>(
    `select pg_get_constraintdef(c.oid) as def
     from pg_constraint c join pg_class t on t.oid = c.conrelid join pg_namespace n on n.oid = t.relnamespace
     where n.nspname = 'public' and t.relname = $1 and c.contype = 'c'
       and pg_get_constraintdef(c.oid) like '%' || $2 || ' = ANY%'`,
    [table, column],
  );
  const values = rows.flatMap((r) =>
    [...r.def.matchAll(/'([^']+)'::text/g)].map((m) => m[1] ?? ''),
  );
  return values;
};

describe('check constraints mirror the shared constants', () => {
  it.each(MIRRORS)('%s.%s', async (table, column, constant) => {
    expect(await checkValues(table, column)).toEqual(Object.values(constant));
  });
});

describe('features table', () => {
  it('equals FEATURES of packages/shared', async () => {
    const rows = await db.admin<{ key: string }>('select key from public.features order by key');
    expect(rows.map((r) => r.key)).toEqual([...FEATURES].sort());
  });
});

// The Zod bounds of decimal fields come from these constants: the columns must match them.
const DECIMALS: readonly [table: string, column: string, decimal: DecimalColumn][] = [
  ['sets', 'weight_kg', SET_WEIGHT_DECIMAL],
  ['sets', 'planned_weight_kg', SET_WEIGHT_DECIMAL],
  ['sets', 'input_value', SET_WEIGHT_DECIMAL],
  ['sets', 'distance_m', DISTANCE_M_DECIMAL],
  ['body_weight_entries', 'weight_kg', BODY_WEIGHT_DECIMAL],
];

describe('numeric columns mirror the shared decimal constants', () => {
  it.each(DECIMALS)('%s.%s', async (table, column, decimal) => {
    const rows = await db.admin<{ precision: number; scale: number }>(
      `select numeric_precision as precision, numeric_scale as scale
       from information_schema.columns
       where table_schema = 'public' and table_name = $1 and column_name = $2`,
      [table, column],
    );
    expect(rows).toEqual([decimal]);
  });
});

describe('the envelope cap mirrors the shared constant', () => {
  it('cmd_max_envelope_bytes() = MAX_ENVELOPE_BYTES', async () => {
    const rows = await db.admin<{ n: number }>('select public.cmd_max_envelope_bytes() as n');
    expect(rows).toEqual([{ n: MAX_ENVELOPE_BYTES }]);
  });
});

describe('the row-change allowlist mirrors the shared table names', () => {
  // Deliberate twin: the allowlist is the server's security boundary and is never sent by
  // the client, so it is kept in SQL (0051 cmd_row_change_tables) and compared here.
  it('cmd_row_change_tables() = TABLE_NAME minus PHONE_ONLY_TABLES', async () => {
    const rows = await db.admin<{ tbl: string }>(
      'select tbl from public.cmd_row_change_tables() order by tbl',
    );
    const shared = Object.values(TABLE_NAME).filter((table) => !PHONE_ONLY_TABLES.has(table));
    expect(rows.map((row) => row.tbl)).toEqual([...shared].sort());
  });
});
