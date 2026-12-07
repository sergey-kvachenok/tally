import { COMMAND_KIND, type PayloadOf } from '@tally/shared/commands';
import { DEFAULT_EXERCISE_TYPE, type UserExercise } from '@tally/shared/model';

import type { ExerciseOption } from '@/lib/library/exercise-option';

import { UI, type WorkoutActionDeps } from './action-deps';

// What the search sheet hands over: an exercise of the library or catalog, or a new name
// ("Create „…“"). A catalog exercise touched for the first time and a new name become a
// library row first (UpsertExercise, no undo: not destructive); the card command follows.

const K = COMMAND_KIND;
type Upsert = PayloadOf<typeof K.UpsertExercise>;

export type ExerciseChoice =
  | { readonly kind: 'option'; readonly option: ExerciseOption }
  | { readonly kind: 'create'; readonly name: string };

const DEFAULT_STEP = { kg: 2.5, lb: 5 } as const;

const upsertOf =
  (choice: ExerciseChoice) =>
  (exerciseId: string): Upsert => {
    const base = {
      exerciseId,
      equipment: null,
      displayUnit: null,
      perSide: false,
      progressionEnabled: true,
      description: null,
    };
    if (choice.kind === 'create') {
      return {
        ...base,
        catalogId: null,
        name: choice.name,
        type: DEFAULT_EXERCISE_TYPE,
        stepKg: DEFAULT_STEP.kg,
        stepLb: DEFAULT_STEP.lb,
      };
    }
    const { option } = choice;
    return {
      ...base,
      catalogId: option.catalogId,
      name: null,
      type: option.type,
      equipment: option.equipment,
      stepKg: option.stepKg,
      stepLb: option.stepLb,
    };
  };

/** The library row id of the choice, creating the row when it has none; null = refused. */
export const exerciseIdOf = (deps: WorkoutActionDeps, choice: ExerciseChoice): string | null => {
  if (choice.kind === 'option' && choice.option.exerciseId !== null)
    return choice.option.exerciseId;
  const build = upsertOf(choice);
  const result = deps.dispatch({
    kind: K.UpsertExercise,
    source: UI,
    payload: ({ newId }) => build(newId()),
  });
  return result.ok ? (result.command.payload as Upsert).exerciseId : null;
};

/** The whole library row with a new step or unit (UpsertExercise carries every field). */
export const exerciseEdit = (
  exercise: UserExercise,
  patch: Partial<Pick<Upsert, 'stepKg' | 'stepLb' | 'displayUnit'>>,
): Upsert => ({
  exerciseId: exercise.id,
  catalogId: exercise.catalogId,
  name: exercise.name,
  type: exercise.type,
  equipment: exercise.equipment,
  stepKg: exercise.stepKg,
  stepLb: exercise.stepLb,
  displayUnit: exercise.displayUnit,
  perSide: exercise.perSide,
  progressionEnabled: exercise.progressionEnabled,
  description: exercise.description,
  ...patch,
});
