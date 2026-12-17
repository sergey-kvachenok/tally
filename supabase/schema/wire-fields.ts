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

const CLOCKS: ReadonlySet<string> = new Set([...ROW_CLOCK_FIELDS, ROW_CREATED_FIELD]);

/** One row of the map, as the function returns it. */
export type WireFieldRow = {
  readonly object: string;
  /** The form this row belongs to: a union's discriminator value, null for a plain object. */
  readonly variant: string | null;
  readonly field: string;
  readonly column_name: string;
  readonly json_type: string;
  readonly nullable: boolean;
  readonly required: boolean;
  readonly discriminator: boolean;
  readonly clock: boolean;
  readonly is_uuid: boolean;
  readonly is_instant: boolean;
};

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

const valuesOf = (row: WireFieldRow): string => {
  const texts = [row.object, row.variant, row.field, row.column_name, row.json_type].map((text) =>
    text === null ? 'null' : sqlLiteral(text),
  );
  const flags = [
    row.nullable,
    row.required,
    row.discriminator,
    row.clock,
    row.is_uuid,
    row.is_instant,
  ];
  return `    (${[...texts, ...flags].join(', ')})`;
};

const recordTypeSql = (name: string, fields: readonly WireField[]): string =>
  [
    `create type ${SERVER_SCHEMA}.${name} as (`,
    fields.map((entry) => `  ${quotedIdentifier(snakeOf(entry.field))} jsonb`).join(',\n'),
    ');',
  ].join('\n');

/** The map function and the record types, as the block holds them. */
export const wireFieldsSql = (): string =>
  [
    `create function ${FUNCTION}()`,
    'returns table (object text, variant text, field text, column_name text, json_type text,',
    '  nullable boolean, required boolean, discriminator boolean, clock boolean, is_uuid boolean,',
    '  is_instant boolean)',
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
