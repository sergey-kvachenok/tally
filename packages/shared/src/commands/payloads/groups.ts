import { z } from 'zod';

import { hasNoDuplicates } from '../../model/catalog-seed';
import {
  archivedGroupSchema,
  GROUP_ROW_RULES,
  groupPlaceSchema,
  groupShape,
  ownGroupSchema,
} from '../../model/group';
import { keepsRowRules } from '../../model/table-shape/row-rules';

const REPEATED_ID_MESSAGE = 'repeated_place_id';

const namedGroupSchema = ownGroupSchema.omit({ userId: true });

/** CreateGroup: the new own group, and the id the row of its place gets. */
export const createGroupPayloadSchema = z.strictObject({
  ...namedGroupSchema.shape,
  placeId: groupPlaceSchema.shape.id,
});

/** RenameGroup: which own group, and its new name. */
export const renameGroupPayloadSchema = z.strictObject(namedGroupSchema.shape);

/** ArchiveGroup: which group of either kind, and the id its row in the archive gets. */
export const archiveGroupPayloadSchema = z
  .strictObject(archivedGroupSchema.omit({ userId: true }).shape)
  .superRefine(keepsRowRules(GROUP_ROW_RULES));

/** One group of either kind. */
const whichGroupSchema = z.strictObject(groupShape).superRefine(keepsRowRules(GROUP_ROW_RULES));

/** UnarchiveGroup: which group. */
export const unarchiveGroupPayloadSchema = whichGroupSchema;

/**
 * OrderGroups: every group outside the archive, in the new order, and the ids that rows of places get
 * which are not there yet: one for each group the account has is always enough.
 */
export const orderGroupsPayloadSchema = z.strictObject({
  order: z.array(whichGroupSchema),
  placeIds: z
    .array(groupPlaceSchema.shape.id)
    .refine(hasNoDuplicates, { error: REPEATED_ID_MESSAGE }),
});
