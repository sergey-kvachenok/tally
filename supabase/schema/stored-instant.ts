import { TIMESTAMP_FRACTION_DIGITS } from '@tally/shared/table-shape';

import { privateFunctionSql } from './function-sql';
import { SERVER_SCHEMA } from './server-schema';
import { sqlLiteral } from './sql-text';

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
  return privateFunctionSql({
    name: FUNCTION,
    parameters: [['value', 'timestamptz']],
    returns: 'timestamptz',
    language: 'sql',
    volatility: 'immutable',
    body: [
      'return case when pg_catalog.isfinite(value)',
      `  then pg_catalog.date_trunc(${sqlLiteral(unit)}, value, 'UTC') end;`,
    ].join('\n'),
  });
};

/** The name of the server's acceptance of a client's timestamp text, and of its block. */
export const TRY_TIMESTAMPTZ_BLOCK = 'cmd_try_timestamptz';
const TRY_FUNCTION = `${SERVER_SCHEMA}.${TRY_TIMESTAMPTZ_BLOCK}`;

/** The to_char token that writes each precision a stored timestamp may have. */
const FRACTION_TOKEN: ReadonlyMap<number, string> = new Map([[MILLISECOND_DIGITS, 'MS']]);

/**
 * The server's half of the clientTs twin (decisions/deliberate-twins.md, Allowed): a client's
 * text is an instant only when it is spelled as the canonical text (four-digit year, UTC `Z`, the
 * stored precision), checked before any cast, and when it is exactly the canonical text of the
 * instant it names, so no cast can round it, read a word, take an offset or roll a time over;
 * none otherwise. The corpus of @tally/shared/corpora proves it accepts what timestampSchema
 * accepts.
 */
export const tryTimestamptzFunctionSql = (digits: number = TIMESTAMP_FRACTION_DIGITS): string => {
  const token = FRACTION_TOKEN.get(digits);
  if (token === undefined) {
    throw new TypeError(`No SQL for a stored timestamp of ${String(digits)} fraction digits`);
  }
  const spelling = `^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}\\.[0-9]{${String(digits)}}Z$`;
  const canonical = `YYYY-MM-DD"T"HH24:MI:SS.${token}"Z"`;
  return privateFunctionSql({
    name: TRY_FUNCTION,
    parameters: [['value', 'text']],
    returns: 'timestamptz',
    language: 'plpgsql',
    volatility: 'stable',
    body: [
      'as $$',
      'declare',
      '  parsed timestamptz;',
      'begin',
      `  if value is null or value !~ ${sqlLiteral(spelling)} then`,
      '    return null;',
      '  end if;',
      '  parsed := value::timestamptz;',
      `  if pg_catalog.to_char(parsed at time zone 'UTC', ${sqlLiteral(canonical)}) = value then`,
      '    return parsed;',
      '  end if;',
      '  return null;',
      'exception when data_exception then',
      '  return null;',
      'end;',
      '$$;',
    ].join('\n'),
  });
};
