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

export const ROW_CHANGE_OP = { Upsert: 'upsert', Update: 'update', Delete: 'delete' } as const;
type RowChangeOp = (typeof ROW_CHANGE_OP)[keyof typeof ROW_CHANGE_OP];

/** The fields `fields` only one row holds together while the field `whileNull` is empty. */
export type UniqueWhileNull<F extends string = string, N extends string = string> = {
  /** The name of its index. */
  readonly index: string;
  readonly fields: readonly F[];
  readonly whileNull: N;
};

type TableFacts<T extends TableName> = {
  readonly key: FieldOf<T>;
  /** The operations a command may write its rows with. */
  readonly ops: readonly RowChangeOp[];
  /** Each list: the fields only one row holds together, besides the key. */
  readonly unique?: readonly (readonly FieldOf<T>[])[];
  readonly uniqueWhileNull?: readonly UniqueWhileNull<FieldOf<T>, NullableFieldOf<T>>[];
  /** Per field that names a row of another table, that table: the row goes with the one it names. */
  readonly cascade?: Readonly<Partial<Record<FieldOf<T>, TableName>>>;
};

/** The field that names the owner of a row, the same in every table. */
export const OWNER_FIELD = 'userId' satisfies FieldOf<TableName>;

/** What a table that says something of a group holds once for each group, of either kind. */
const ONCE_PER_GROUP = GROUP_FIELDS.map((field) => [OWNER_FIELD, field] as const);

const { Upsert, Update, Delete } = ROW_CHANGE_OP;

export const TABLE_FACTS = {
  user_settings: { key: OWNER_FIELD, ops: [Update] },
  own_groups: { key: 'id', ops: [Upsert] },
  group_places: {
    key: 'id',
    ops: [Upsert],
    unique: ONCE_PER_GROUP,
  },
  archived_groups: {
    key: 'id',
    ops: [Upsert, Delete],
    unique: ONCE_PER_GROUP,
  },
  exercises: { key: 'id', ops: [Upsert, Delete] },
  exercise_sets: { key: 'id', ops: [Upsert, Delete], cascade: { exerciseId: 'exercises' } },
  exercise_edits: { key: 'id', ops: [Upsert], unique: [[OWNER_FIELD, 'exerciseSlug']] },
  exercise_edit_sets: { key: 'id', ops: [Upsert, Delete], cascade: { editsId: 'exercise_edits' } },
  archived_exercises: {
    key: 'id',
    ops: [Upsert, Delete],
    unique: [[OWNER_FIELD, 'exerciseSlug']],
  },
  workouts: {
    key: 'id',
    ops: [Upsert],
    uniqueWhileNull: [
      { index: 'workouts_active_idx', fields: [OWNER_FIELD], whileNull: 'finishedAt' },
    ],
  },
  workout_exercises: { key: 'id', ops: [Upsert, Delete], cascade: { workoutId: 'workouts' } },
  workout_sets: {
    key: 'id',
    ops: [Upsert, Delete],
    cascade: { workoutExerciseId: 'workout_exercises' },
  },
} as const satisfies { readonly [T in TableName]: TableFacts<T> };
