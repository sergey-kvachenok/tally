import { z } from 'zod';

import { GROUP_NAME_MAX_LENGTH, MUSCLE_GROUP, type MuscleGroup } from './exercise-constants';
import { uuidSchema } from './row-fields';
import type { RowRule } from './table-shape/row-rules';
import { filledTextSchema, wholeBetweenSchema } from './table-shape/scalar-domain';

// A group of the library (requirements 2.2): a muscle group, which is a value of the shared list, or one
// of the user's own, which is a row. What names a group of either kind has a field for each.

const WRONG_GROUP_MESSAGE = { Name: 'wrong_group_name', Place: 'wrong_group_place' } as const;

export const groupShape = {
  muscleGroup: z.enum(MUSCLE_GROUP).nullable(),
  /** The id of an own group. */
  ownGroupId: uuidSchema.nullable(),
};
export type GroupFields = z.infer<z.ZodObject<typeof groupShape>>;

/** «Без группы». */
export const NO_GROUP: GroupFields = { muscleGroup: null, ownGroupId: null };

/** The fields of the group among those of what is in it. */
export const groupPartOf = ({ muscleGroup, ownGroupId }: GroupFields): GroupFields => ({
  muscleGroup,
  ownGroupId,
});

/** What is in a group is in one, or in none. */
export const GROUP_RULES: readonly RowRule<keyof GroupFields>[] = [
  { when: 'muscleGroup', field: 'ownGroupId', must: 'empty' },
];
/** What is about a group is about exactly one. */
export const GROUP_ROW_RULES: readonly RowRule<keyof GroupFields>[] = [
  { exactlyOne: ['muscleGroup', 'ownGroupId'] },
];

/** One text for a group of either kind: a muscle group, or the id of an own group. */
export type GroupKey = string;
export const groupKeyOf = ({ muscleGroup, ownGroupId }: GroupFields): GroupKey | null =>
  muscleGroup ?? ownGroupId;

/** The muscle groups in the order of requirements 2.2. */
export const MUSCLE_GROUPS: readonly MuscleGroup[] = Object.values(MUSCLE_GROUP);
export const isMuscleGroup = (value: unknown): value is MuscleGroup =>
  MUSCLE_GROUPS.some((group) => group === value);

/** The fields that name the group of a key. */
export const groupFieldsOf = (key: GroupKey): GroupFields =>
  isMuscleGroup(key) ? { ...NO_GROUP, muscleGroup: key } : { ...NO_GROUP, ownGroupId: key };

/** An own group. It is never deleted: it only goes to the archive. */
export const ownGroupSchema = z.object({
  id: uuidSchema,
  userId: uuidSchema,
  name: filledTextSchema({ maxLength: GROUP_NAME_MAX_LENGTH }, WRONG_GROUP_MESSAGE.Name),
});
export type OwnGroup = z.infer<typeof ownGroupSchema>;

const groupRowShape = { id: uuidSchema, userId: uuidSchema, ...groupShape };

/** The most a Postgres integer holds: the requirements do not bound the number of groups. */
const GROUP_PLACE_MAX = 2_147_483_647;

/**
 * The place of a group among all of them, of either kind, those in the archive too. A muscle group
 * without a row has the place of requirements 2.2 (exercise/groups.ts).
 */
export const groupPlaceSchema = z.object({
  ...groupRowShape,
  position: wholeBetweenSchema({ min: 0, max: GROUP_PLACE_MAX }, WRONG_GROUP_MESSAGE.Place),
});
export type GroupPlace = z.infer<typeof groupPlaceSchema>;

/**
 * A group in the archive: it is there while its row is. The row says nothing of the exercises of the
 * group, and they say nothing of it (decisions/data-model.md, "The archive is rows of its own").
 */
export const archivedGroupSchema = z.object(groupRowShape);
export type ArchivedGroup = z.infer<typeof archivedGroupSchema>;
