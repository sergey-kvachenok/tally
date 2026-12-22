import { COMMAND_ANSWER_BLOCK, commandAnswerSql } from './command-answer';
import { createTableSql } from './postgres-ddl';
import { SERVER_SCHEMA } from './server-schema';
import { SERVER_TABLE_SHAPES } from './server-tables';
import {
  STORED_INSTANT_BLOCK,
  storedInstantFunctionSql,
  TRY_TIMESTAMPTZ_BLOCK,
  tryTimestamptzFunctionSql,
} from './stored-instant';
import { WIRE_FIELDS_BLOCK, wireFieldsSql } from './wire-fields';

// Every generated piece of the server schema, by the name of its block in the migrations: the
// stored-instant function, the acceptance of a client's timestamp text, the map of the wire keys,
// the server's answer to a batch and the `create table` of each server table (server-tables.ts).

export const generatedBlocks = (): ReadonlyMap<string, string> =>
  new Map([
    [STORED_INSTANT_BLOCK, storedInstantFunctionSql()],
    [TRY_TIMESTAMPTZ_BLOCK, tryTimestamptzFunctionSql()],
    [WIRE_FIELDS_BLOCK, wireFieldsSql()],
    [COMMAND_ANSWER_BLOCK, commandAnswerSql()],
    ...SERVER_TABLE_SHAPES.map(
      (shape) =>
        [
          shape.name,
          createTableSql(SERVER_SCHEMA, shape.name, shape.columns, shape.parent),
        ] as const,
    ),
  ]);
