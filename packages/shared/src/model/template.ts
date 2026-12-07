import { z } from 'zod';

import { NOTE_MAX_LENGTH, TEMPLATE_NAME_MAX_LENGTH } from './program-constants';
import {
  nonNegativeSecondsSchema,
  nullableTimestampSchema,
  ownedImmutableRowSchema,
  ownedRowSchema,
  positionSchema,
  positiveSecondsSchema,
  textSchema,
  uuidSchema,
} from './row-fields';

// Rows of the template tables (0005). A template points at its current version; versions
// and their exercises are immutable.

export const noteTextSchema = textSchema.max(NOTE_MAX_LENGTH);

export const templateSchema = ownedRowSchema.extend({
  name: textSchema.min(1).max(TEMPLATE_NAME_MAX_LENGTH),
  defaultRestSec: positiveSecondsSchema.nullable(),
  note: noteTextSchema.nullable(),
  archivedAt: nullableTimestampSchema,
  currentVersionId: uuidSchema.nullable(),
});
export type Template = z.infer<typeof templateSchema>;

export const templateVersionSchema = ownedImmutableRowSchema.extend({
  templateId: uuidSchema,
  versionNo: z.int().positive(),
  defaultRestSec: positiveSecondsSchema.nullable(),
  note: noteTextSchema.nullable(),
});
export type TemplateVersion = z.infer<typeof templateVersionSchema>;

/** Superset settings shared by template and workout groups. */
export const supersetFieldsSchema = z.object({
  rounds: z.int().positive(),
  innerRestSec: nonNegativeSecondsSchema,
  restAfterRoundSec: positiveSecondsSchema.nullable(),
});

export const templateSupersetGroupSchema = supersetFieldsSchema.extend({
  id: uuidSchema,
  userId: uuidSchema,
  versionId: uuidSchema,
});
export type TemplateSupersetGroup = z.infer<typeof templateSupersetGroupSchema>;

export const templateExerciseSchema = z.object({
  id: uuidSchema,
  userId: uuidSchema,
  versionId: uuidSchema,
  exerciseId: uuidSchema,
  position: positionSchema,
  workSets: z.int().nonnegative(),
  targetRepsMin: z.int().positive().nullable(),
  targetRepsMax: z.int().positive().nullable(),
  targetSeconds: positiveSecondsSchema.nullable(),
  warmupSets: z.int().nonnegative(),
  restSec: positiveSecondsSchema.nullable(),
  supersetGroupId: uuidSchema.nullable(),
  note: noteTextSchema.nullable(),
});
export type TemplateExercise = z.infer<typeof templateExerciseSchema>;
