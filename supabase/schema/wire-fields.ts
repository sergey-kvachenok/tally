import { sentCommandSchema } from '@tally/shared/wire';
import { rowChangeWireSchema } from '@tally/shared/row-change';
import {
  ROW_CLOCK_FIELDS,
  ROW_CREATED_FIELD,
  snakeOf,
  WIRE_KIND,
  type WireField,
  type WireKind,
  wireFieldsOf,
} from '@tally/shared/table-shape';

import { SERVER_SCHEMA } from './server-schema';
import { SERVER_ROW_SCHEMAS } from './server-tables';

// The server's map of the wire keys, rendered from the shared schemas that own them: for each
// wire object (the sent command, a row change, the stored row of each server table) every
// camelCase key, its column by the one spelling rule, its JSON type and form. The write path
// checks a client's raw JSON against it and re-keys it with it before any conversion; SQL never
// spells a wire key or the spelling rule. The sent command and the row change also get a record
// type whose attributes the write path reads, so a renamed key fails its first call loudly.

export const WIRE_FIELDS_BLOCK = 'wire_fields';
const FUNCTION = `${SERVER_SCHEMA}.cmd_wire_fields`;

/** The wire objects with a record type, by the type's name (the object's name in the map). */
const WIRE_RECORDS = [
  { name: 'cmd_envelope', schema: sentCommandSchema },
  { name: 'cmd_row_change', schema: rowChangeWireSchema },
] as const;

/** What jsonb_typeof gives for each wire kind. */
const JSON_TYPE: Readonly<Record<WireKind, string>> = {
  [WIRE_KIND.Text]: 'string',
  [WIRE_KIND.Uuid]: 'string',
  [WIRE_KIND.Timestamp]: 'string',
  [WIRE_KIND.Integer]: 'number',
  [WIRE_KIND.Boolean]: 'boolean',
  [WIRE_KIND.Object]: 'object',
  [WIRE_KIND.Array]: 'array',
};

/** The attribute type a record keeps each kind in: text forms stay text, checked apart. */
const RECORD_TYPE: Readonly<Record<WireKind, string>> = {
  [WIRE_KIND.Text]: 'text',
  [WIRE_KIND.Uuid]: 'text',
  [WIRE_KIND.Timestamp]: 'text',
  [WIRE_KIND.Integer]: 'integer',
  [WIRE_KIND.Boolean]: 'boolean',
  [WIRE_KIND.Object]: 'jsonb',
  [WIRE_KIND.Array]: 'jsonb',
};

const CLOCKS: ReadonlySet<string> = new Set([...ROW_CLOCK_FIELDS, ROW_CREATED_FIELD]);

/** One row of the map, as the function returns it. */
export type WireFieldRow = {
  readonly object: string;
  readonly field: string;
  readonly column_name: string;
  readonly json_type: string;
  readonly nullable: boolean;
  readonly required: boolean;
  readonly clock: boolean;
  readonly is_uuid: boolean;
  readonly is_instant: boolean;
};

const rowOf = (object: string, entry: WireField, clock: boolean): WireFieldRow => ({
  object,
  field: entry.field,
  column_name: snakeOf(entry.field),
  json_type: JSON_TYPE[entry.kind],
  nullable: entry.nullable,
  required: entry.required,
  clock,
  is_uuid: entry.kind === WIRE_KIND.Uuid,
  is_instant: entry.kind === WIRE_KIND.Timestamp,
});

/** Every row of the map, in object and declaration order. */
export const wireFieldRows = (): readonly WireFieldRow[] => [
  ...WIRE_RECORDS.flatMap(({ name, schema }) =>
    wireFieldsOf(schema).map((entry) => rowOf(name, entry, false)),
  ),
  ...SERVER_ROW_SCHEMAS.flatMap(({ name, schema }) =>
    wireFieldsOf(schema).map((entry) => rowOf(name, entry, CLOCKS.has(entry.field))),
  ),
];

const literal = (value: string): string => `'${value.replaceAll("'", "''")}'`;
const quoted = (name: string): string => `"${name.replaceAll('"', '""')}"`;

const valuesOf = (row: WireFieldRow): string =>
  `    (${[row.object, row.field, row.column_name, row.json_type].map(literal).join(', ')}, ${[
    row.nullable,
    row.required,
    row.clock,
    row.is_uuid,
    row.is_instant,
  ].join(', ')})`;

const recordTypeSql = (name: string, fields: readonly WireField[]): string =>
  [
    `create type ${SERVER_SCHEMA}.${name} as (`,
    fields
      .map((entry) => `  ${quoted(snakeOf(entry.field))} ${RECORD_TYPE[entry.kind]}`)
      .join(',\n'),
    ');',
  ].join('\n');

/** The map function and the record types, as the block holds them. */
export const wireFieldsSql = (): string =>
  [
    `create function ${FUNCTION}()`,
    'returns table (object text, field text, column_name text, json_type text, nullable boolean,',
    '  required boolean, clock boolean, is_uuid boolean, is_instant boolean)',
    'language sql',
    'immutable',
    "set search_path = ''",
    'as $$',
    '  values',
    wireFieldRows().map(valuesOf).join(',\n'),
    '$$;',
    `revoke all on function ${FUNCTION}() from public, anon, authenticated;`,
    ...WIRE_RECORDS.map(({ name, schema }) => recordTypeSql(name, wireFieldsOf(schema))),
  ].join('\n');
