import type { z } from 'zod';

import { GROUP_FIELDS } from '../group';
import { NAMED_EXERCISE_FIELDS } from '../named-exercise';
import { RUNNING } from '../workout';
import { CATALOG_TABLE, type CatalogTableName } from './catalog-tables';
import type { ROW_SCHEMAS } from './row-schemas';

// What the row schema of a user's table (ROW_SCHEMAS) does not say, declared once per table. Every
// field named here is typed as one of its own table, so a name no schema has does not compile. The
// lookups by table are derived in row-change-tables.ts, the phone's keys and indexes from those.

type RowSchemas = typeof ROW_SCHEMAS;
/** A table of the user's rows: ROW_SCHEMAS is the one list of them. */
export type TableName = keyof RowSchemas;

type StoredRowOf<T extends TableName> = z.infer<RowSchemas[T]>;
type FieldOf<T extends TableName> = keyof StoredRowOf<T> & string;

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

/** Only one row of the table holds the text `is` in `field`. */
export type OneWhile<F extends string = string, V = string> = {
  /** The name of its index. */
  readonly index: string;
  readonly field: F;
  readonly is: V;
};

/** What a delete of the row a reference names does: its rows go too, or it is refused. */
export const ON_DELETE = { Cascade: 'cascade', Refuse: 'refuse' } as const;

/** The field `field`, when it holds something, is the key of a row of the table `to`. */
export type Reference<F extends string = string> = {
  readonly field: F;
  readonly to: TableName | CatalogTableName;
  readonly onDelete: (typeof ON_DELETE)[keyof typeof ON_DELETE];
};

type TableFacts<T extends TableName> = {
  readonly key: FieldOf<T>;
  /** The operations a command may write its rows with. */
  readonly ops: readonly RowChangeOp[];
  /** Each list: the fields only one row holds together, besides the key. */
  readonly unique?: readonly (readonly FieldOf<T>[])[];
  readonly oneWhile?: { [F in FieldOf<T>]: OneWhile<F, StoredRowOf<T>[F]> }[FieldOf<T>];
  readonly references?: readonly Reference<FieldOf<T>>[];
  /** Each field a query finds the rows by that no key and no rule above finds them by. */
  readonly foundBy?: readonly FieldOf<T>[];
};

/** What a table that says something of a group holds once for each group, of either kind. */
const ONCE_PER_GROUP = GROUP_FIELDS.map((field) => [field] as const);

/** What a table that says something of an exercise of either kind holds once for each. */
const ONCE_PER_EXERCISE = NAMED_EXERCISE_FIELDS.map((field) => [field] as const);

/** The own group of a row, and the catalog exercise a row is about. Neither is ever deleted. */
const OWN_GROUP = { field: 'ownGroupId', to: 'own_groups', onDelete: ON_DELETE.Refuse } as const;
const CATALOG_EXERCISE = {
  field: 'exerciseSlug',
  to: CATALOG_TABLE.Exercises,
  onDelete: ON_DELETE.Refuse,
} as const;

/** The own exercise a row outlives: its delete is refused while there is such a row. */
const OWN_EXERCISE = {
  field: 'exerciseId',
  to: 'exercises',
  onDelete: ON_DELETE.Refuse,
} as const;

const { Insert, Upsert, Update, Delete } = ROW_CHANGE_OP;
const { Cascade } = ON_DELETE;

export const TABLE_FACTS = {
  user_settings: { key: 'id', ops: [Update] },
  own_groups: { key: 'id', ops: [Insert, Upsert] },
  group_places: {
    key: 'id',
    ops: [Insert, Upsert],
    unique: ONCE_PER_GROUP,
    references: [OWN_GROUP],
  },
  archived_groups: {
    key: 'id',
    ops: [Insert, Delete],
    unique: ONCE_PER_GROUP,
    references: [OWN_GROUP],
  },
  exercises: { key: 'id', ops: [Insert, Upsert, Delete], references: [OWN_GROUP] },
  exercise_sets: {
    key: 'id',
    ops: [Insert, Upsert, Delete],
    references: [{ field: 'exerciseId', to: 'exercises', onDelete: Cascade }],
  },
  exercise_edits: {
    key: 'id',
    ops: [Insert, Upsert, Delete],
    unique: [['exerciseSlug']],
    references: [CATALOG_EXERCISE, OWN_GROUP],
  },
  exercise_edit_sets: {
    key: 'id',
    ops: [Insert, Upsert, Delete],
    references: [{ field: 'editsId', to: 'exercise_edits', onDelete: Cascade }],
  },
  archived_exercises: {
    key: 'id',
    ops: [Insert, Delete],
    unique: ONCE_PER_EXERCISE,
    references: [CATALOG_EXERCISE, OWN_EXERCISE],
  },
  workouts: {
    key: 'id',
    ops: [Insert, Upsert, Delete],
    oneWhile: { index: 'workouts_active_idx', ...RUNNING },
  },
  workout_exercises: {
    key: 'id',
    ops: [Insert, Upsert, Delete],
    references: [
      { field: 'workoutId', to: 'workouts', onDelete: Cascade },
      CATALOG_EXERCISE,
      OWN_EXERCISE,
    ],
    foundBy: ['workoutId', ...NAMED_EXERCISE_FIELDS],
  },
  workout_sets: {
    key: 'id',
    ops: [Insert, Upsert, Delete],
    references: [{ field: 'workoutExerciseId', to: 'workout_exercises', onDelete: Cascade }],
    foundBy: ['workoutExerciseId'],
  },
} as const satisfies { readonly [T in TableName]: TableFacts<T> };
