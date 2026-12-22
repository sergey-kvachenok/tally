import { SERVER_SCHEMA } from '../schema/server-schema';
import { sqlLiteral } from '../schema/sql-text';
import { type SchemaDb, SETTINGS_TABLE } from './harness';

// A trigger that fails the write of a settings row with a SQLSTATE of the check's choice: what a
// failure in the middle of a batch is made with. The schema tests fail the marker theme with the
// SQLSTATE a test sets (failWith), or not at all while none is set: temporary and other classes, and
// a data refusal (class 22) of one edit in the phone's end-to-end tests. The live check
// (live/write-path-check.ts) fails it for its own test account only.

const FAIL_SETTING = 'tally_test.fail_code';
export const FAILING_THEME = 'steel';

type FailingTrigger = {
  /** The schema that holds the trigger function. */
  readonly schema: string;
  /** SQL condition on the marker row (`new`) for it to fail. */
  readonly when: string;
  /** SQL expression of the SQLSTATE. */
  readonly code: string;
};

/** The statements that make the write of a marker-theme settings row fail when `when` holds. */
export const failingTrigger = ({ schema, when, code }: FailingTrigger): readonly string[] => [
  `
  create function ${schema}.zz_fail_on_marker() returns trigger language plpgsql set search_path = '' as $$
  begin
    if new.theme = ${sqlLiteral(FAILING_THEME)} and ${when} then
      raise exception using errcode = ${code},
        message = 'injected', detail = 'a detail the client must not see';
    end if;
    return new;
  end $$`,
  `create trigger zz_fail_on_marker before update on ${SETTINGS_TABLE}
    for each row execute function ${schema}.zz_fail_on_marker()`,
];

const SET_CODE = `pg_catalog.current_setting(${sqlLiteral(FAIL_SETTING)}, true)`;

/** Installs the trigger; it fails nothing until failWith sets a code. */
export const injectFailure = async (db: SchemaDb): Promise<void> => {
  const statements = failingTrigger({
    schema: SERVER_SCHEMA,
    when: `${SET_CODE} <> ''`,
    code: SET_CODE,
  });
  for (const statement of statements) await db.admin(statement);
};

/** The SQLSTATE the marker theme's write fails with from now on; '' turns it off. */
export const failWith = async (db: SchemaDb, code: string): Promise<void> => {
  await db.admin('select pg_catalog.set_config($1, $2, false)', [FAIL_SETTING, code]);
};
