import { z } from 'zod';

import { NONE_OR_AT_LEAST_DOMAINS } from './scalar-domain';

// How a row field is stored, read from its Zod schema: the one reader of Zod's internals. The
// kinds and checks name no database, so every DDL renderer (SQLite on the phone, Postgres on the
// server) and the row mapper read the same answer.

export const STORAGE_KIND = {
  Text: 'text',
  Uuid: 'uuid',
  Timestamp: 'timestamp',
  Integer: 'integer',
  Boolean: 'boolean',
} as const;
export type StorageKind = (typeof STORAGE_KIND)[keyof typeof STORAGE_KIND];

/** The row-local domains a renderer can enforce as a check (deliberate-twins.md, Allowed). */
export const COLUMN_CHECK = { OneOf: 'one_of', NoneOrAtLeast: 'none_or_at_least' } as const;
export type ColumnCheck =
  | { readonly kind: typeof COLUMN_CHECK.OneOf; readonly values: readonly string[] }
  | {
      readonly kind: typeof COLUMN_CHECK.NoneOrAtLeast;
      readonly none: number;
      readonly min: number;
    };

export type Storage = {
  readonly kind: StorageKind;
  readonly nullable: boolean;
  readonly check: ColumnCheck | null;
};

/** The string formats a column type holds exactly; any other format is refused. */
const UUID_FORMAT = 'uuid';
const DATETIME_FORMAT = 'datetime';
/** The integer format whose range is a Postgres integer's. */
const INT32_FORMAT = 'int32';
const CUSTOM_CHECK = 'custom';

const refuse = (type: string, why: string): never => {
  throw new TypeError(`A row field of type ${type} ${why}`);
};

const stringKind = (field: z.core.$ZodType, type: string): StorageKind => {
  const def = field._zod.def as { format?: string; local?: boolean };
  if (def.format === undefined) return STORAGE_KIND.Text;
  if (def.format === UUID_FORMAT) return STORAGE_KIND.Uuid;
  if (def.format === DATETIME_FORMAT && def.local !== true) return STORAGE_KIND.Timestamp;
  return refuse(type, `has the format ${def.format}, which no column type holds`);
};

/**
 * The storage of one row field. It supports only the forms the row schemas use: plain strings,
 * uuids, ISO timestamps with a zone, enums of strings, booleans and 32-bit integers, each
 * optionally nullable. Every other form is refused loudly, never guessed, and so is every check
 * no renderer would enforce (a length, a pattern, a refine without a registered domain, a check
 * that changes the value): the stored domain would then differ from the schema's.
 * storage-of.test.ts probes each form, so a Zod update that changes them fails there.
 */
export const storageOf = (field: z.core.$ZodType): Storage => {
  const nullable = field instanceof z.ZodNullable;
  const inner: z.core.$ZodType = field instanceof z.ZodNullable ? field.unwrap() : field;
  const type = inner._zod.def.type;
  const parts = field === inner ? [field] : [field, inner];
  const checks = parts.flatMap((part) => part._zod.def.checks ?? []);
  const plain = (kind: StorageKind): Storage => {
    if (checks.length > 0) refuse(type, 'has a check no renderer enforces');
    return { kind, nullable, check: null };
  };
  if (type === 'string') return plain(stringKind(inner, type));
  if (type === 'boolean') return plain(STORAGE_KIND.Boolean);
  if (inner instanceof z.ZodEnum) {
    const values = inner.options.filter((value): value is string => typeof value === 'string');
    if (values.length < inner.options.length) refuse(type, 'has a member that is not a string');
    return { ...plain(STORAGE_KIND.Text), check: { kind: COLUMN_CHECK.OneOf, values } };
  }
  if (inner instanceof z.ZodNumber && inner.format === INT32_FORMAT) {
    const domain = NONE_OR_AT_LEAST_DOMAINS.get(inner);
    if (domain === undefined) return plain(STORAGE_KIND.Integer);
    // The domain's own refine is its one check; any other check would go unrendered.
    const [own, ...others] = checks;
    if (own?._zod.def.check !== CUSTOM_CHECK || others.length > 0) {
      refuse(type, 'adds a check to its domain');
    }
    const check = { kind: COLUMN_CHECK.NoneOrAtLeast, none: domain.none, min: domain.min };
    return { kind: STORAGE_KIND.Integer, nullable, check };
  }
  return refuse(type, 'has no storage kind');
};
