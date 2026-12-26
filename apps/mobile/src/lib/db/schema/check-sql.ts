import {
  BLANK_CHARACTERS,
  COLUMN_CHECK,
  type ColumnCheck,
  type ColumnSpec,
  FIELD_STATE,
  INT32_MAX,
  INT32_MIN,
  type RowRule,
  snakeOf,
  STORAGE_KIND,
  type StorageKind,
  TIMESTAMP_MIN,
  uuidSchema,
} from '@tally/shared/model';

import { sqlText } from '../sql-text';

// The checks of a table, rendered from what its row schema says: of each column alone (storageOf) and of
// the columns of a row together (ROW_RULES). A check is a sentence SQLite answers true or false, never
// null, which would pass: a column that may be null is asked about first.

const charactersSql = (characters: string): string =>
  `char(${Array.from(characters, (character) => String(character.codePointAt(0))).join(', ')})`;
const allOf = (...parts: readonly string[]): string => parts.join(' AND ');
const isOfType = (column: string, type: 'text' | 'integer' | 'real'): string =>
  `typeof(${column}) = ${sqlText(type)}`;

/** What GLOB reads as the expression does: classes of characters, and the characters of a uuid. */
const GLOB_PATTERN = /^(?:\[[0-9a-zA-Z-]+\]|[0-9a-f-])+$/;

/**
 * The patterns of a uuid for GLOB, from the regular expression uuidSchema matches: its alternatives, with
 * each repeated class written out.
 */
const uuidGlobs = (): readonly string[] => {
  const alternatives = (uuidSchema._zod.def.pattern?.source ?? '')
    .replace(/^\^\(/, '')
    .replace(/\)\$$/, '')
    .split('|')
    .map((one) =>
      one.replace(/(\[[^\]]+\])\{(\d+)\}/g, (_, characters: string, times: string) =>
        characters.repeat(Number(times)),
      ),
    );
  if (!alternatives.every((one) => GLOB_PATTERN.test(one))) {
    throw new TypeError(`GLOB cannot say what a uuid is: ${alternatives.join(' | ')}`);
  }
  return alternatives;
};
const UUID_GLOBS = uuidGlobs();

/** What a value is stored as. SQLite turns a value into the type of its column only when it can. */
const KIND_CHECK: Readonly<Record<StorageKind, (column: string) => string>> = {
  [STORAGE_KIND.Text]: (column) => isOfType(column, 'text'),
  // As many bytes as characters: what follows a NUL character is neither matched nor in length().
  [STORAGE_KIND.Uuid]: (column) =>
    allOf(
      isOfType(column, 'text'),
      `length(CAST(${column} AS BLOB)) = length(${column})`,
      `(${UUID_GLOBS.map((glob) => `${column} GLOB ${sqlText(glob)}`).join(' OR ')})`,
    ),
  [STORAGE_KIND.Timestamp]: (column) => isOfType(column, 'text'),
  [STORAGE_KIND.Integer]: (column) =>
    allOf(
      isOfType(column, 'integer'),
      `${column} BETWEEN ${String(INT32_MIN)} AND ${String(INT32_MAX)}`,
    ),
  [STORAGE_KIND.Decimal]: (column) => isOfType(column, 'real'),
  [STORAGE_KIND.Boolean]: (column) => `${column} IN (0, 1)`,
};

const domainSql = (column: string, check: ColumnCheck): string => {
  switch (check.kind) {
    case COLUMN_CHECK.OneOf:
      return `${column} IN (${check.values.map(sqlText).join(', ')})`;
    case COLUMN_CHECK.StoredInstant:
      // The text SQLite itself writes for the instant it reads: IS is false where it reads none.
      return allOf(
        `${column} GLOB '[0-9][0-9][0-9][0-9]-*'`,
        `${column} >= ${sqlText(TIMESTAMP_MIN)}`,
        `${column} IS strftime('%Y-%m-%dT%H:%M:%fZ', ${column}, '+0 seconds')`,
      );
    case COLUMN_CHECK.NoneOrAtLeast:
      return `(${column} = ${String(check.none)} OR ${column} >= ${String(check.min)})`;
    case COLUMN_CHECK.WholeBetween:
      return `${column} BETWEEN ${String(check.min)} AND ${String(check.max)}`;
    case COLUMN_CHECK.DecimalBetween:
      return allOf(
        `${column} BETWEEN ${String(check.min)} AND ${String(check.max)}`,
        `round(${column}, ${String(check.scale)}) = ${column}`,
      );
    case COLUMN_CHECK.FilledText:
      return allOf(
        `instr(${column}, char(0)) = 0`,
        `trim(${column}, ${charactersSql(BLANK_CHARACTERS)}) <> ''`,
        `length(${column}) <= ${String(check.maxLength)}`,
      );
    case COLUMN_CHECK.CalendarDay:
      // As for an instant: the text SQLite writes for the day it reads.
      return allOf(
        `${column} GLOB '[0-9][0-9][0-9][0-9]-*'`,
        `${column} >= ${sqlText(check.min)}`,
        `${column} IS strftime('%Y-%m-%d', ${column}, '+0 days')`,
      );
  }
};

/** What a value of the column is, alone. */
export const columnCheckSql = ({ name, kind, nullable, check }: ColumnSpec): string => {
  const parts = [KIND_CHECK[kind](name), ...(check === null ? [] : [domainSql(name, check)])];
  return nullable ? `${name} IS NULL OR (${allOf(...parts)})` : allOf(...parts);
};

/** What the columns say about each other: `rule`, over the columns of its fields. */
export const rowRuleSql = (rule: RowRule, columns: readonly ColumnSpec[]): string => {
  const isSet = (field: string): string => {
    const name = snakeOf(field);
    const column = columns.find((candidate) => candidate.name === name);
    if (column === undefined) throw new TypeError(`A row rule names no column: ${field}`);
    // A flag that is off is nothing set, as in row-rules.ts.
    return column.kind === STORAGE_KIND.Boolean ? `${name} IS 1` : `${name} IS NOT NULL`;
  };
  if ('exactlyOne' in rule) {
    return `${rule.exactlyOne.map((field) => `(${isSet(field)})`).join(' + ')} = 1`;
  }
  if ('notBefore' in rule) {
    const [later, earlier] = [snakeOf(rule.field), snakeOf(rule.notBefore)];
    return `NOT (${isSet(rule.field)}) OR (${isSet(rule.notBefore)} AND ${later} >= ${earlier})`;
  }
  const field = `(${isSet(rule.field)})`;
  const applies =
    rule.is === undefined ? isSet(rule.when) : `${snakeOf(rule.when)} IS ${sqlText(rule.is)}`;
  return `NOT (${applies}) OR ${rule.must === FIELD_STATE.Set ? field : `NOT ${field}`}`;
};
