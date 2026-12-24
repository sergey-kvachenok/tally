import type { z } from 'zod';

// What the fields of one row say about each other, held as data: the payloads refuse a row that
// breaks a rule and the server's table has the rule as a check rendered from here
// (supabase/schema/postgres-ddl.ts), so each rule is written once.

/** Whether a field holds something: false, for a flag, is nothing. */
const isSet = (value: unknown): boolean => value !== null && value !== undefined && value !== false;

export const FIELD_STATE = { Set: 'set', Empty: 'empty' } as const;

/** While the field `when` is set, `field` must be set, or must be empty. */
export type PairRule<F extends string = string> = {
  readonly when: F;
  readonly field: F;
  readonly must: (typeof FIELD_STATE)[keyof typeof FIELD_STATE];
};
/** One of the fields is set and the others are empty. None of them is a flag. */
export type ExactlyOneRule<F extends string = string> = { readonly exactlyOne: readonly F[] };
export type RowRule<F extends string = string> = PairRule<F> | ExactlyOneRule<F>;

const BROKEN_ROW_RULE_MESSAGE = 'broken_row_rule';

const isKept = (row: Readonly<Record<string, unknown>>, rule: RowRule): boolean =>
  'exactlyOne' in rule
    ? rule.exactlyOne.filter((field) => isSet(row[field])).length === 1
    : !isSet(row[rule.when]) || isSet(row[rule.field]) === (rule.must === FIELD_STATE.Set);

/** The fields a broken rule is reported at. */
const fieldsOf = (rule: RowRule): readonly string[] =>
  'exactlyOne' in rule ? rule.exactlyOne : [rule.field];

/** A Zod refinement that refuses an object breaking one of `rules`, at the fields it is about. */
export const keepsRowRules =
  (rules: readonly RowRule[]) =>
  (row: Readonly<Record<string, unknown>>, context: z.RefinementCtx): void => {
    for (const rule of rules) {
      if (isKept(row, rule)) continue;
      for (const field of fieldsOf(rule)) {
        context.addIssue({ code: 'custom', path: [field], message: BROKEN_ROW_RULE_MESSAGE });
      }
    }
  };
