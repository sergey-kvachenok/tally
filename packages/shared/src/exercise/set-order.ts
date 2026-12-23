import type { ExerciseSet } from '../model/exercise';

/** The order of an exercise's sets: by place, a tie by id (decisions/commands.md, "Order ties"). */
export const inSetOrder = (
  a: Pick<ExerciseSet, 'id' | 'position'>,
  b: Pick<ExerciseSet, 'id' | 'position'>,
): number => a.position - b.position || (a.id < b.id ? -1 : 1);
