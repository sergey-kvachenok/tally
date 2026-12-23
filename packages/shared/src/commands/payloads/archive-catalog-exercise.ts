import { z } from 'zod';

import { archivedExerciseSchema } from '../../model/archived-exercise';

/** ArchiveCatalogExercise: which one, and the id its row in the archive gets. */
export const archiveCatalogExercisePayloadSchema = z.strictObject(
  archivedExerciseSchema.omit({ userId: true }).shape,
);
