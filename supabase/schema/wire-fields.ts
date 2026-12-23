import { rowChangeWireSchema } from '@tally/shared/row-change';
import {
  ROW_CLOCK_FIELDS,
  ROW_CREATED_FIELD,
  snakeOf,
  WIRE_KIND,
  type WireField,
  type WireKind,
  wireFieldsOf,
  wireVariantsOf,
} from '@tally/shared/table-shape';
import { sentCommandSchema } from '@tally/shared/wire';

import { privateFunctionSql } from './function-sql';
import { SERVER_SCHEMA } from './server-schema';
import { SERVER_ROW_SCHEMAS } from './server-tables';
import { quotedIdentifier, sqlLiteral } from './sql-text';

// The server's map of the wire keys, rendered from the shared schemas that own them: for each
// wire object (the sent command, a row change, the stored row of each server table) and each
// form it may take (a row change per operation), every camelCase key the form permits, its column
// by the one spelling rule, whether the form requires it, its JSON type and form. The write path
// checks a client's raw JSON against it and re-keys it with it before any conversion; SQL never
// spells a wire key or the spelling rule. The sent command and the row change also get a record
// type of their raw JSON values (jsonb, nothing converted) whose attributes the write path reads,
// so a renamed key fails its first call loudly.

export const WIRE_FIELDS_BLOCK = 'wire_fields';
const FUNCTION = `${SERVER_SCHEMA}.cmd_wire_fields`;

/** The wire objects with a record type, by the type's name (the object's name in the map). */
export const WIRE_RECORDS = [
  { name: 'cmd_envelope', schema: sentCommandSchema },
  { name: 'cmd_row_change', schema: rowChangeWireSchema },
] as const;

/** What jsonb_typeof gives for each wire kind. */
const JSON_TYPE: Readonly<Record<WireKind, string>> = {
  [WIRE_KIND.Text]: 'string',
  [WIRE_KIND.Uuid]: 'string',
  [WIRE_KIND.Timestamp]: 'string',
  [WIRE_KIND.Integer]: 'number',
  [WIRE_KIND.Decimal]: 'number',
  [WIRE_KIND.Boolean]: 'boolean',
  [WIRE_KIND.Object]: 'object',
  [WIRE_KIND.Array]: 'array',
};

const CLOCKS: ReadonlySet<string> = new Set([...ROW_CLOCK_FIELDS, ROW_CREATED_FIELD]);

const TEXT = { sql: 'text', nullable: false } as const;
const NULLABLE_TEXT = { sql: 'text', nullable: true } as const;
const FLAG = { sql: 'boolean', nullable: false } as const;
type MapColumn = typeof TEXT | typeof NULLABLE_TEXT | typeof FLAG;

/**
 * The columns of a row of the map, in the order the function returns them: the one list its row
 * type, its values and its `returns table` derive from.
 */
const MAP_COLUMNS = {
  object: TEXT,
  /** The form this row belongs to: a union's discriminator value, null for a plain object. */
  variant: NULLABLE_TEXT,
  field: TEXT,
  column_name: TEXT,
  json_type: TEXT,
  nullable: FLAG,
  required: FLAG,
  discriminator: FLAG,
  clock: FLAG,
  is_uuid: FLAG,
  is_instant: FLAG,
} as const satisfies Readonly<Record<string, MapColumn>>;

type ValueOf<C extends MapColumn> = C extends typeof FLAG
  ? boolean
  : C extends typeof NULLABLE_TEXT
    ? string | null
    : string;

/** One row of the map, as the function returns it. */
export type WireFieldRow = {
  readonly [K in keyof typeof MAP_COLUMNS]: ValueOf<(typeof MAP_COLUMNS)[K]>;
};
const COLUMN_NAMES = Object.keys(MAP_COLUMNS) as readonly (keyof typeof MAP_COLUMNS)[];

type Wire = Parameters<typeof wireVariantsOf>[0];

const rowsOf = (object: string, schema: Wire, clocks: ReadonlySet<string>): WireFieldRow[] => {
  const { discriminator, variants } = wireVariantsOf(schema);
  return variants.flatMap(({ name, fields }) =>
    fields.map((entry) => ({
      object,
      variant: name,
      field: entry.field,
      column_name: snakeOf(entry.field),
      json_type: JSON_TYPE[entry.kind],
      nullable: entry.nullable,
      required: entry.required,
      discriminator: entry.field === discriminator,
      clock: clocks.has(entry.field),
      is_uuid: entry.kind === WIRE_KIND.Uuid,
      is_instant: entry.kind === WIRE_KIND.Timestamp,
    })),
  );
};

/** Every row of the map, in object, form and declaration order. */
export const wireFieldRows = (): readonly WireFieldRow[] => [
  ...WIRE_RECORDS.flatMap(({ name, schema }) => rowsOf(name, schema, new Set())),
  ...SERVER_ROW_SCHEMAS.flatMap(({ name, schema }) => rowsOf(name, schema, CLOCKS)),
];

const valueSql = (value: string | boolean | null): string => {
  if (value === null) return 'null';
  return typeof value === 'boolean' ? String(value) : sqlLiteral(value);
};

const valuesOf = (row: WireFieldRow): string =>
  `    (${COLUMN_NAMES.map((column) => valueSql(row[column])).join(', ')})`;

const RESULT_SQL = [
  'table (',
  COLUMN_NAMES.map((column) => `  ${column} ${MAP_COLUMNS[column].sql}`).join(',\n'),
  ')',
].join('\n');

const recordTypeSql = (name: string, fields: readonly WireField[]): string =>
  [
    `create type ${SERVER_SCHEMA}.${name} as (`,
    fields.map((entry) => `  ${quotedIdentifier(snakeOf(entry.field))} jsonb`).join(',\n'),
    ');',
  ].join('\n');

/** The map function and the record types, as the block holds them. */
export const wireFieldsSql = (): string =>
  [
    privateFunctionSql({
      name: FUNCTION,
      parameters: [],
      returns: RESULT_SQL,
      language: 'sql',
      volatility: 'immutable',
      body: ['as $$', '  values', wireFieldRows().map(valuesOf).join(',\n'), '$$;'].join('\n'),
    }),
    ...WIRE_RECORDS.map(({ name, schema }) => recordTypeSql(name, wireFieldsOf(schema))),
  ].join('\n');
