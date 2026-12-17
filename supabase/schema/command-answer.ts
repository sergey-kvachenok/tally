import {
  applyCommandsAnswerSchema,
  COMMAND_RESULT,
  type CommandOutcome,
  commandOutcomeSchema,
  SERVER_REFUSAL,
} from '@tally/shared/wire';

import { SERVER_SCHEMA } from './server-schema';

// The answer of apply_commands, rendered from the shared wire contract that the phone parses it
// with: the refusal codes by the key the SQL names them with (cmd_refusal('InvalidPayload')), one
// outcome (cmd_outcome) and the whole answer (cmd_answer). SQL never spells an answer key, a
// result or a refusal code.

export const COMMAND_ANSWER_BLOCK = 'command_answer';

const literal = (value: string): string => `'${value.replaceAll("'", "''")}'`;

/** The SQL that gives each key of an outcome, from the parameters of cmd_outcome. */
const OUTCOME_VALUE: { readonly [K in keyof CommandOutcome]-?: string } = {
  index: 'answer_index',
  commandId: 'command_id',
  result: `case when refusal_reason is null then ${literal(COMMAND_RESULT.Applied)} else ${literal(
    COMMAND_RESULT.Refused,
  )} end`,
  refusalReason: 'refusal_reason',
  duplicate: 'duplicate',
};

/** The key of the answer that holds the outcomes. */
const RESULTS_KEY: keyof typeof applyCommandsAnswerSchema.shape = 'results';

const refusalSql = (): string =>
  [
    `create function ${SERVER_SCHEMA}.cmd_refusal(reason_key text)`,
    'returns text',
    'language plpgsql',
    'immutable',
    "set search_path = ''",
    'as $$',
    'begin',
    '  case reason_key',
    ...Object.entries(SERVER_REFUSAL).map(
      ([key, code]) => `    when ${literal(key)} then return ${literal(code)};`,
    ),
    '  end case;',
    'end;',
    '$$;',
    `revoke all on function ${SERVER_SCHEMA}.cmd_refusal(text) from public, anon, authenticated;`,
  ].join('\n');

const outcomeSql = (): string => {
  const keys = Object.keys(commandOutcomeSchema.shape) as (keyof CommandOutcome)[];
  const pairs = keys.map((key) => `${literal(key)}, ${OUTCOME_VALUE[key]}`).join(',\n  ');
  const signature = `${SERVER_SCHEMA}.cmd_outcome(answer_index integer, command_id text, refusal_reason text, duplicate boolean)`;
  return [
    `create function ${signature}`,
    'returns jsonb',
    'language sql',
    'immutable',
    "set search_path = ''",
    `return pg_catalog.jsonb_build_object(\n  ${pairs}\n);`,
    `revoke all on function ${SERVER_SCHEMA}.cmd_outcome(integer, text, text, boolean) from public, anon, authenticated;`,
  ].join('\n');
};

const answerSql = (): string =>
  [
    `create function ${SERVER_SCHEMA}.cmd_answer(outcomes jsonb)`,
    'returns jsonb',
    'language sql',
    'immutable',
    "set search_path = ''",
    `return pg_catalog.jsonb_build_object(${literal(RESULTS_KEY)}, outcomes);`,
    `revoke all on function ${SERVER_SCHEMA}.cmd_answer(jsonb) from public, anon, authenticated;`,
  ].join('\n');

/** The refusal codes, the outcome and the answer, as the block holds them. */
export const commandAnswerSql = (): string => [refusalSql(), outcomeSql(), answerSql()].join('\n');
