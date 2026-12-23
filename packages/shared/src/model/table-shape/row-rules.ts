import type { z } from 'zod';

// What the fields of one row say about each other, held as data: the payloads refuse a row that
// breaks a rule and the server's table has the rule as a check rendered from here
// (supabase/schema/postgres-ddl.ts), so each rule is written once.

/** Whether a field holds something: false, for a flag, is nothing. */
const isSet = (value: unknown): boolean => value !== null && value !== undefined && value !== false;

export const FIELD_STATE = { Set: 'set', Empty: 'empty' } as const;

/** While the field `when` is set, `field` must be set, or must be empty. */
export type RowRule<F extends string = string> = {
  readonly when: F;
  readonly field: F;
  readonly must: (typeof FIELD_STATE)[keyof typeof FIELD_STATE];
};

const BROKEN_ROW_RULE_MESSAGE = 'broken_row_rule';

const isKept = (row: Readonly<Record<string, unknown>>, { when, field, must }: RowRule): boolean =>
  !isSet(row[when]) || isSet(row[field]) === (must === FIELD_STATE.Set);

/** A Zod refinement that refuses an object breaking one of `rules`, at the field it is about. */
export const keepsRowRules =
  (rules: readonly RowRule[]) =>
  (row: Readonly<Record<string, unknown>>, context: z.RefinementCtx): void => {
    for (const rule of rules) {
      if (isKept(row, rule)) continue;
      context.addIssue({ code: 'custom', path: [rule.field], message: BROKEN_ROW_RULE_MESSAGE });
    }
  };
