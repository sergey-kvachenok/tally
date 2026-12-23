import { z } from 'zod';

import { catalogExerciseRowShape } from './catalog-exercise-row';

/**
 * A catalog exercise the user put in the archive: it is there while its row is. The row says nothing
 * of the exercise, and the edits of the exercise say nothing of the archive (decisions/data-model.md,
 * "The archive is rows of its own").
 */
export const archivedExerciseSchema = z.object(catalogExerciseRowShape);
export type ArchivedExercise = z.infer<typeof archivedExerciseSchema>;
