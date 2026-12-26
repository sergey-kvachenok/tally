import { z } from 'zod';

import { exerciseSetSchema, PLANNED_SET_RULES } from '../../model/exercise';
import { keepsRowRules } from '../../model/table-shape/row-rules';

/** A set as it is stored; whose it is, the row beside it says. */
const storedSetSchema = exerciseSetSchema.omit({ userId: true, exerciseId: true });
export type StoredSet = z.infer<typeof storedSetSchema>;

/**
 * The sets of a command that brings stored rows back, each at its place. What a table holds is taken, not
 * only what a form saves: a set too many, two at one place or one of another type come back too
 * (decisions/commands.md, "An own exercise is deleted with its sets by one command").
 */
export const storedSetsSchema = z.array(
  z.strictObject(storedSetSchema.shape).superRefine(keepsRowRules(PLANNED_SET_RULES)),
);

/** The rows of either table of sets, without their owner and their clocks. */
export const storedSetsOf = (sets: readonly StoredSet[]): StoredSet[] =>
  sets.map((set) => storedSetSchema.parse(set));
