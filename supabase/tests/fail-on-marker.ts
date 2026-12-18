import { sqlLiteral } from '../schema/sql-text';
import type { SchemaDb } from './harness';

// A test-only trigger that fails the write of a settings row whose theme is the marker theme,
// with the SQLSTATE a test sets (failWith), or not at all while none is set. The failure tests
// raise temporary and other classes with it; the phone's end-to-end tests make one edit a data
// refusal (class 22) with it.

const FAIL_SETTING = 'tally_test.fail_code';
export const FAILING_THEME = 'steel';

const INJECT_FAILURE = [
  `
  create function public.zz_fail_on_marker() returns trigger language plpgsql as $$
  begin
    if new.theme = ${sqlLiteral(FAILING_THEME)} and pg_catalog.current_setting(${sqlLiteral(FAIL_SETTING)}, true) <> '' then
      raise exception using errcode = pg_catalog.current_setting(${sqlLiteral(FAIL_SETTING)}),
        message = 'injected', detail = 'a detail the client must not see';
    end if;
    return new;
  end $$`,
  `create trigger zz_fail_on_marker before update on public.user_settings
    for each row execute function public.zz_fail_on_marker()`,
];

/** Installs the trigger; it fails nothing until failWith sets a code. */
export const injectFailure = async (db: SchemaDb): Promise<void> => {
  for (const statement of INJECT_FAILURE) await db.admin(statement);
};

/** The SQLSTATE the marker theme's write fails with from now on; '' turns it off. */
export const failWith = async (db: SchemaDb, code: string): Promise<void> => {
  await db.admin('select pg_catalog.set_config($1, $2, false)', [FAIL_SETTING, code]);
};
