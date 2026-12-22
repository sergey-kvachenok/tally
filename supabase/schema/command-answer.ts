import {
  applyCommandsAnswerSchema,
  COMMAND_RESULT,
  type CommandOutcome,
  commandOutcomeFieldsSchema,
  REASON_OF_RESULT,
  registerDeviceAnswerSchema,
  REGISTRATION_REFUSED_SQLSTATE,
  SERVER_REFUSAL,
} from '@tally/shared/wire';

import { privateFunctionSql } from './function-sql';
import { SERVER_SCHEMA } from './server-schema';
import { sqlLiteral } from './sql-text';

// The answer of apply_commands, rendered from the shared wire contract that the phone parses it
// with: the refusal codes by the key the SQL names them with (cmd_refusal('InvalidPayload')), one
// outcome (cmd_outcome), the whole answer (cmd_answer), register_device's answer
// (cmd_register_answer) and the SQLSTATE it refuses its arguments with (cmd_registration_refused).
// SQL never spells an answer key, a result or a refusal code.

export const COMMAND_ANSWER_BLOCK = 'command_answer';

/** The one result whose outcome has, or has not, a refusal reason (REASON_OF_RESULT). */
const resultWithReason = (has: boolean): string => {
  const results = Object.values(COMMAND_RESULT).filter(
    (result) => REASON_OF_RESULT[result].safeParse(null).success !== has,
  );
  const [result] = results;
  if (results.length !== 1 || result === undefined) {
    throw new Error('a refusal reason does not tell the result of an outcome');
  }
  return result;
};

/** The SQL that gives each key of an outcome, from the parameters of cmd_outcome. */
const OUTCOME_VALUE: { readonly [K in keyof CommandOutcome]-?: string } = {
  index: 'answer_index',
  commandId: 'command_id',
  result: `case when refusal_reason is null then ${sqlLiteral(resultWithReason(false))} else ${sqlLiteral(
    resultWithReason(true),
  )} end`,
  refusalReason: 'refusal_reason',
  duplicate: 'duplicate',
};

/** The key of the answer that holds the outcomes. */
const RESULTS_KEY: keyof typeof applyCommandsAnswerSchema.shape = 'results';

const refusalSql = (): string =>
  privateFunctionSql({
    name: `${SERVER_SCHEMA}.cmd_refusal`,
    parameters: [['reason_key', 'text']],
    returns: 'text',
    language: 'plpgsql',
    volatility: 'immutable',
    body: [
      'as $$',
      'begin',
      '  case reason_key',
      ...Object.entries(SERVER_REFUSAL).map(
        ([key, code]) => `    when ${sqlLiteral(key)} then return ${sqlLiteral(code)};`,
      ),
      '  end case;',
      'end;',
      '$$;',
    ].join('\n'),
  });

const outcomeSql = (): string => {
  const keys = Object.keys(commandOutcomeFieldsSchema.shape) as (keyof CommandOutcome)[];
  const pairs = keys.map((key) => `${sqlLiteral(key)}, ${OUTCOME_VALUE[key]}`).join(',\n  ');
  return privateFunctionSql({
    name: `${SERVER_SCHEMA}.cmd_outcome`,
    parameters: [
      ['answer_index', 'integer'],
      ['command_id', 'text'],
      ['refusal_reason', 'text'],
      ['duplicate', 'boolean'],
    ],
    returns: 'jsonb',
    language: 'sql',
    volatility: 'immutable',
    body: `return pg_catalog.jsonb_build_object(\n  ${pairs}\n);`,
  });
};

const answerSql = (): string =>
  privateFunctionSql({
    name: `${SERVER_SCHEMA}.cmd_answer`,
    parameters: [['outcomes', 'jsonb']],
    returns: 'jsonb',
    language: 'sql',
    volatility: 'immutable',
    body: `return pg_catalog.jsonb_build_object(${sqlLiteral(RESULTS_KEY)}, outcomes);`,
  });

/**
 * The answer of register_device: its one key, read from the shared schema, holding whether the
 * caller is the open phone. A schema of another shape is refused here, never guessed.
 */
const registerAnswerSql = (): string => {
  const keys = Object.keys(registerDeviceAnswerSchema.shape);
  const [key] = keys;
  if (keys.length !== 1 || key === undefined) {
    throw new Error(`register_device answers one key; the schema has ${keys.join(', ')}`);
  }
  return privateFunctionSql({
    name: `${SERVER_SCHEMA}.cmd_register_answer`,
    parameters: [['is_open', 'boolean']],
    returns: 'jsonb',
    language: 'sql',
    volatility: 'immutable',
    body: `return pg_catalog.jsonb_build_object(${sqlLiteral(key)}, is_open);`,
  });
};

const registrationRefusedSql = (): string =>
  privateFunctionSql({
    name: `${SERVER_SCHEMA}.cmd_registration_refused`,
    parameters: [],
    returns: 'text',
    language: 'sql',
    volatility: 'immutable',
    body: `return ${sqlLiteral(REGISTRATION_REFUSED_SQLSTATE)};`,
  });

/** The refusal codes, the outcome, the answer and the registration's answer and refusal: the block. */
export const commandAnswerSql = (): string =>
  [refusalSql(), outcomeSql(), answerSql(), registerAnswerSql(), registrationRefusedSql()].join(
    '\n',
  );
