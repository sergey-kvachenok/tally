import { z } from 'zod';

import { EXERCISE_NAME_MAX_LENGTH } from './exercise-constants';
import { textSchema } from './row-fields';

// Field schemas of the shared exercise catalog (reference data, no user_id).

export const catalogSlugSchema = z.string().regex(/^[a-z0-9-]{2,60}$/);
export const exerciseNameSchema = textSchema.min(1).max(EXERCISE_NAME_MAX_LENGTH);
