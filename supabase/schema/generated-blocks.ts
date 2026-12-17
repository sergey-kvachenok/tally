import { createTableSql } from './postgres-ddl';
import { SERVER_SCHEMA } from './server-schema';
import { SERVER_TABLE_SHAPES } from './server-tables';
import { STORED_INSTANT_BLOCK, storedInstantFunctionSql } from './stored-instant';

// Every generated piece of the server schema, by the name of its block in the migrations: the
// stored-instant function and the `create table` of each server table.

export const generatedBlocks = (): ReadonlyMap<string, string> =>
  new Map([
    [STORED_INSTANT_BLOCK, storedInstantFunctionSql()],
    ...SERVER_TABLE_SHAPES.map(
      (shape) => [shape.name, createTableSql(SERVER_SCHEMA, shape.name, shape.columns)] as const,
    ),
  ]);
