import { z } from 'zod';

import { timestampSchema } from '../row-fields';
import { DOMAIN_KIND, type ScalarDomain, scalarDomainOf } from './scalar-domain';

// How a row field is stored, read from its Zod schema: the one reader of Zod's internals. The
// kinds and checks name no database, so every DDL renderer (SQLite on the phone, Postgres on the
// server) and the row mapper read the same answer.

export const STORAGE_KIND = {
  Text: 'text',
  Uuid: 'uuid',
  Timestamp: 'timestamp',
  Integer: 'integer',
  /** A number with decimals; how many, its domain says. */
  Decimal: 'decimal',
  Boolean: 'boolean',
} as const;
export type StorageKind = (typeof STORAGE_KIND)[keyof typeof STORAGE_KIND];

/** The row-local domains a renderer can enforce as a check (deliberate-twins.md, Allowed). */
export const COLUMN_CHECK = {
  OneOf: 'one_of',
  StoredInstant: 'stored_instant',
  ...DOMAIN_KIND,
} as const;
export type ColumnCheck =
  | { readonly kind: typeof COLUMN_CHECK.OneOf; readonly values: readonly string[] }
  | { readonly kind: typeof COLUMN_CHECK.StoredInstant }
  | ScalarDomain;

export type Storage = {
  readonly kind: StorageKind;
  readonly nullable: boolean;
  readonly check: ColumnCheck | null;
};

/** The string formats a column holds; each only in the one form the row schemas use. */
const UUID_FORMAT = 'uuid';
/** The integer format whose range is a Postgres integer's. */
const INT32_FORMAT = 'int32';

type StringDef = { readonly format?: string; readonly version?: string };

/** What a value of each registered domain is stored as. */
const DOMAIN_STORAGE: Readonly<Record<ScalarDomain['kind'], StorageKind>> = {
  [DOMAIN_KIND.NoneOrAtLeast]: STORAGE_KIND.Integer,
  [DOMAIN_KIND.WholeBetween]: STORAGE_KIND.Integer,
  [DOMAIN_KIND.DecimalBetween]: STORAGE_KIND.Decimal,
  [DOMAIN_KIND.FilledText]: STORAGE_KIND.Text,
};

const refuse = (type: string, why: string): never => {
  throw new TypeError(`A row field of type ${type} ${why}`);
};

/**
 * A string's storage: plain text, or a uuid of any version (a version-specific uuid would need a
 * check no renderer writes). Every other form is refused; a stored timestamp is timestampSchema
 * itself (storageOf).
 */
const stringStorage = (field: z.core.$ZodType, type: string): Omit<Storage, 'nullable'> => {
  const def = field._zod.def as StringDef;
  if (def.format === undefined) return { kind: STORAGE_KIND.Text, check: null };
  if (def.format === UUID_FORMAT && def.version === undefined) {
    return { kind: STORAGE_KIND.Uuid, check: null };
  }
  return refuse(type, `has a ${def.format} form that no column holds exactly`);
};

/**
 * The storage of one row field. It supports only the forms the row schemas use: plain strings,
 * uuids, the stored timestamp (timestampSchema), enums of strings, booleans, 32-bit integers and the
 * registered domains (scalar-domain.ts), each optionally nullable. Every other form is refused loudly, never guessed, and so is every check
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
  if (inner === timestampSchema) {
    // The stored timestamp is the one schema, its own check included; one added on a nullable
    // wrapper would go unrendered.
    if (field !== inner && (field._zod.def.checks ?? []).length > 0) {
      refuse(type, 'adds a check to the stored timestamp');
    }
    return { kind: STORAGE_KIND.Timestamp, nullable, check: { kind: COLUMN_CHECK.StoredInstant } };
  }
  const plain = (kind: StorageKind): Storage => {
    if (checks.length > 0) refuse(type, 'has a check no renderer enforces');
    return { kind, nullable, check: null };
  };
  const domain = scalarDomainOf(inner);
  if (domain !== undefined) {
    // The domain's own refine is its one check; one on a nullable wrapper would go unrendered.
    if (checks.length !== 1) refuse(type, 'adds a check to its domain');
    return { kind: DOMAIN_STORAGE[domain.kind], nullable, check: domain };
  }
  if (type === 'string') return { ...plain(STORAGE_KIND.Text), ...stringStorage(inner, type) };
  if (type === 'boolean') return plain(STORAGE_KIND.Boolean);
  if (inner instanceof z.ZodEnum) {
    const values = inner.options.filter((value): value is string => typeof value === 'string');
    if (values.length < inner.options.length) refuse(type, 'has a member that is not a string');
    return { ...plain(STORAGE_KIND.Text), check: { kind: COLUMN_CHECK.OneOf, values } };
  }
  if (inner instanceof z.ZodNumber && inner.format === INT32_FORMAT) {
    return plain(STORAGE_KIND.Integer);
  }
  return refuse(type, 'has no storage kind');
};
