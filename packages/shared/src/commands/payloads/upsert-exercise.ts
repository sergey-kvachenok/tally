import { z } from 'zod';

import { ownExerciseNameSchema } from '../../model/catalog';
import { userExerciseSchema } from '../../model/user-exercise';

const NAME_OR_CATALOG_MESSAGE = 'name_or_catalog_required';

/**
 * UpsertExercise: every editable library field of one exercise; creates the row or replaces
 * those fields. An own exercise carries its name; a catalog one may leave it null (catalog
 * name), at most OWN_EXERCISE_NAME_MAX_LENGTH. Hidden, archive and merge have their own
 * commands (S9).
 */
export const upsertExercisePayloadSchema = z
  .strictObject({
    exerciseId: userExerciseSchema.shape.id,
    name: ownExerciseNameSchema.nullable(),
    ...userExerciseSchema.pick({
      catalogId: true,
      type: true,
      equipment: true,
      stepKg: true,
      stepLb: true,
      displayUnit: true,
      perSide: true,
      progressionEnabled: true,
      description: true,
    }).shape,
  })
  .refine((e) => e.catalogId !== null || e.name !== null, { error: NAME_OR_CATALOG_MESSAGE });
export type UpsertExercisePayload = z.infer<typeof upsertExercisePayloadSchema>;
