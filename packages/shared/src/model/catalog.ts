import { z } from 'zod';

import { EXERCISE_NAME_MAX_LENGTH } from './exercise-constants';
import { filledTextSchema } from './table-shape/scalar-domain';

// The fields the exercises of the catalog and the user's own have in common.

const WRONG_NAME_MESSAGE = 'wrong_exercise_name';

export const catalogSlugSchema = z.string().regex(/^[a-z0-9-]{2,60}$/);
/** An exercise's name (requirements 2.3 «Название»); empty or blank text is none. */
export const exerciseNameSchema = filledTextSchema(
  { maxLength: EXERCISE_NAME_MAX_LENGTH },
  WRONG_NAME_MESSAGE,
);
