import { TIMESTAMP_FRACTION_DIGITS } from '@tally/shared/table-shape';

import { SERVER_SCHEMA } from './server-schema';

// The one SQL definition of an instant as it is stored: cut to the precision of a stored
// timestamp (TIMESTAMP_FRACTION_DIGITS, packages/shared), and none for infinity, which is not an
// instant. Rendered into a generated function that the generated column checks and the server
// clocks call, and so will the pull bound (decisions/offline.md, "Pull"); nothing else spells
// the unit. It sees the stored instant, never
// the text the client sent: the cast to timestamptz runs first (.1230001Z rounds to .123).

/** The name of the function and of its generated block. */
export const STORED_INSTANT_BLOCK = 'stored_instant';
const FUNCTION = `${SERVER_SCHEMA}.${STORED_INSTANT_BLOCK}`;

const MILLISECOND_DIGITS = 3;
/** The date_trunc unit of each precision a stored timestamp may have; any other is refused. */
const TRUNCATION_UNIT: ReadonlyMap<number, string> = new Map([
  [MILLISECOND_DIGITS, 'milliseconds'],
]);

/** A call of the function on an SQL operand. */
export const storedInstantOf = (operand: string): string => `${FUNCTION}(${operand})`;

/** The function, for the precision of a stored timestamp. */
export const storedInstantFunctionSql = (digits: number = TIMESTAMP_FRACTION_DIGITS): string => {
  const unit = TRUNCATION_UNIT.get(digits);
  if (unit === undefined) {
    throw new TypeError(`No SQL for a stored timestamp of ${String(digits)} fraction digits`);
  }
  return [
    `create function ${FUNCTION}(value timestamptz)`,
    'returns timestamptz',
    'language sql',
    'immutable',
    "set search_path = ''",
    `return case when pg_catalog.isfinite(value)`,
    `  then pg_catalog.date_trunc('${unit}', value, 'UTC') end;`,
  ].join('\n');
};
