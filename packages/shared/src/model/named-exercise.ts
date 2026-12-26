import { z } from 'zod';

import { catalogExerciseRowShape } from './catalog-exercise-row';
import { uuidSchema } from './row-fields';
import type { RowRule } from './table-shape/row-rules';

// How a row that is about one exercise of the library names it (decisions/data-model.md, "A catalog
// exercise is referred to directly"): one of the catalog by its slug, one of the user's own by its row.

export const namedExerciseShape = {
  exerciseSlug: catalogExerciseRowShape.exerciseSlug.nullable(),
  /** The id of an own exercise. */
  exerciseId: uuidSchema.nullable(),
};
export type NamedExercise = z.infer<z.ZodObject<typeof namedExerciseShape>>;
/** The fields that name an exercise, one for each kind. */
export const NAMED_EXERCISE_FIELDS = Object.keys(
  namedExerciseShape,
) as readonly (keyof NamedExercise)[];

export const NAMED_EXERCISE_RULES: readonly RowRule<keyof NamedExercise>[] = [
  { exactlyOne: NAMED_EXERCISE_FIELDS },
];

/** The id an exercise has in the library: the slug of a catalog one, the row's id of an own one. */
export const exerciseKeyOf = ({ exerciseSlug, exerciseId }: NamedExercise): string | null =>
  exerciseSlug ?? exerciseId;

/** The fields that name the exercise of a key. */
export const namedExerciseOf = (key: string, isOwn: boolean): NamedExercise =>
  isOwn ? { exerciseSlug: null, exerciseId: key } : { exerciseSlug: key, exerciseId: null };
