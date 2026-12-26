import type { Command, CommandOf, PayloadOf } from '../commands/command';
import type { ApplyResult } from '../commands/apply/apply-result';
import type { ImplementedKind } from '../commands/payloads';
import type { COMMAND_KIND } from '../commands/vocabulary';
import { newSet } from '../exercise/set-editor';
import { EMPTY_EXERCISE_SETTINGS } from '../model/exercise';
import { groupPartOf } from '../model/group';
import { TEST_ID } from './ids';
import { makeExercise } from './rows';

export const makeCommand = <K extends ImplementedKind>(
  kind: K,
  payload: PayloadOf<K>,
): CommandOf<K> => ({ kind, payload }) as CommandOf<K>;

type ExerciseForm = PayloadOf<typeof COMMAND_KIND.SaveExercise>;

/** The form of an own exercise nobody set, with one empty set (makeExercise, makeExerciseSet). */
export const makeExerciseForm = (overrides: Partial<ExerciseForm> = {}): ExerciseForm => {
  const exercise = makeExercise();
  const { id, name, type } = exercise;
  const sets = [newSet(TEST_ID.ExerciseSet)];
  return {
    id,
    name,
    type,
    ...groupPartOf(exercise),
    ...EMPTY_EXERCISE_SETTINGS,
    sets,
    ...overrides,
  };
};

/** The inverse of an applied result, or null when there is none. */
export const inverseOf = (result: ApplyResult): Command | null =>
  result.ok ? (result.inverse ?? null) : null;
