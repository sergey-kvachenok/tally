import type { z } from 'zod';

// What the fields of one row say about each other, held as data: the payloads refuse a row that
// breaks a rule, and the phone's tables have it as a check generated from here, so each
// rule is written once.

/** Whether a field holds something: false, for a flag, is nothing. */
const isSet = (value: unknown): boolean => value !== null && value !== undefined && value !== false;

export const FIELD_STATE = { Set: 'set', Empty: 'empty' } as const;

/** While the field `when` is set, or holds the text `is`, `field` must be set, or must be empty. */
export type PairRule<F extends string = string> = {
  readonly when: F;
  readonly is?: string;
  readonly field: F;
  readonly must: (typeof FIELD_STATE)[keyof typeof FIELD_STATE];
};
/** One of the fields is set and the others are empty. None of them is a flag. */
export type ExactlyOneRule<F extends string = string> = { readonly exactlyOne: readonly F[] };
/** The stored timestamp `field`, when there is one, needs the one of `notBefore` and is not before it. */
export type NotBeforeRule<F extends string = string> = {
  readonly field: F;
  readonly notBefore: F;
};
export type RowRule<F extends string = string> = PairRule<F> | ExactlyOneRule<F> | NotBeforeRule<F>;

const BROKEN_ROW_RULE_MESSAGE = 'broken_row_rule';

/** Stored timestamps are texts of one width, so their order is the order in time (timestampSchema). */
const isNotBefore = (later: unknown, earlier: unknown): boolean =>
  typeof later === 'string' && typeof earlier === 'string' && later >= earlier;

const isKept = (row: Readonly<Record<string, unknown>>, rule: RowRule): boolean => {
  if ('exactlyOne' in rule)
    return rule.exactlyOne.filter((field) => isSet(row[field])).length === 1;
  if ('notBefore' in rule) {
    return !isSet(row[rule.field]) || isNotBefore(row[rule.field], row[rule.notBefore]);
  }
  const applies = rule.is === undefined ? isSet(row[rule.when]) : row[rule.when] === rule.is;
  return !applies || isSet(row[rule.field]) === (rule.must === FIELD_STATE.Set);
};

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
