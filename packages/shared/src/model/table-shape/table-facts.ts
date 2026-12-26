import type { z } from 'zod';

import { GROUP_FIELDS } from '../group';
import type { ROW_SCHEMAS } from './row-schemas';

// What the row schema of a user's table (ROW_SCHEMAS) does not say, declared once per table. Every
// field named here is typed as one of its own table, so a name no schema has does not compile. The
// lookups by table are derived in row-change-tables.ts, the phone's keys and indexes from those.

type RowSchemas = typeof ROW_SCHEMAS;
/** A table of the user's rows: ROW_SCHEMAS is the one list of them. */
export type TableName = keyof RowSchemas;

type StoredRowOf<T extends TableName> = z.infer<RowSchemas[T]>;
type FieldOf<T extends TableName> = keyof StoredRowOf<T> & string;
type NullableFieldOf<T extends TableName> = {
  [F in FieldOf<T>]: null extends StoredRowOf<T>[F] ? F : never;
}[FieldOf<T>];

/**
 * How a row is written: a new one, a whole row over the one there is, some of its fields, or away. A new
 * one never takes the place of another (mergeRowChange).
 */
export const ROW_CHANGE_OP = {
  Insert: 'insert',
  Upsert: 'upsert',
  Update: 'update',
  Delete: 'delete',
} as const;
type RowChangeOp = (typeof ROW_CHANGE_OP)[keyof typeof ROW_CHANGE_OP];

/** Only one row of the table has the field `whileNull` empty. */
export type OneWhileNull<N extends string = string> = {
  /** The name of its index. */
  readonly index: string;
  readonly whileNull: N;
};

type TableFacts<T extends TableName> = {
  readonly key: FieldOf<T>;
  /** The operations a command may write its rows with. */
  readonly ops: readonly RowChangeOp[];
  /** Each list: the fields only one row holds together, besides the key. */
  readonly unique?: readonly (readonly FieldOf<T>[])[];
  readonly oneWhileNull?: OneWhileNull<NullableFieldOf<T>>;
};

/** What a table that says something of a group holds once for each group, of either kind. */
const ONCE_PER_GROUP = GROUP_FIELDS.map((field) => [field] as const);

const { Insert, Upsert, Update, Delete } = ROW_CHANGE_OP;

export const TABLE_FACTS = {
  user_settings: { key: 'id', ops: [Update] },
  own_groups: { key: 'id', ops: [Insert, Upsert] },
  group_places: {
    key: 'id',
    ops: [Insert, Upsert],
    unique: ONCE_PER_GROUP,
  },
  archived_groups: {
    key: 'id',
    ops: [Insert, Delete],
    unique: ONCE_PER_GROUP,
  },
  exercises: { key: 'id', ops: [Insert, Upsert, Delete] },
  exercise_sets: { key: 'id', ops: [Insert, Upsert, Delete] },
  exercise_edits: { key: 'id', ops: [Insert, Upsert, Delete], unique: [['exerciseSlug']] },
  exercise_edit_sets: { key: 'id', ops: [Insert, Upsert, Delete] },
  archived_exercises: {
    key: 'id',
    ops: [Insert, Delete],
    unique: [['exerciseSlug']],
  },
  workouts: {
    key: 'id',
    ops: [Insert],
    oneWhileNull: { index: 'workouts_active_idx', whileNull: 'finishedAt' },
  },
  workout_exercises: { key: 'id', ops: [Insert, Upsert, Delete] },
  workout_sets: { key: 'id', ops: [Insert, Upsert, Delete] },
} as const satisfies { readonly [T in TableName]: TableFacts<T> };
