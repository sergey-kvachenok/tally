import { z } from 'zod';

import { namedExerciseShape } from './named-exercise';
import { uuidSchema } from './row-fields';

/**
 * An exercise the user put in the archive, of the catalog or an own one: it is there while its row is.
 * The row says nothing of the exercise, and the exercise and its edits say nothing of the archive
 * (decisions/data-model.md, "The archive is rows of its own").
 */
export const archivedExerciseSchema = z.object({ id: uuidSchema, ...namedExerciseShape });
export type ArchivedExercise = z.infer<typeof archivedExerciseSchema>;
