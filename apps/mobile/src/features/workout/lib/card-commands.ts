import { COMMAND_KIND, COMMAND_SOURCE, type PayloadOf } from '@tally/shared/commands';
import {
  SET_STATUS,
  WORKOUT_EXERCISE_STATUS,
  type WeightUnit,
  type WorkoutExercise,
  type WorkoutSet,
} from '@tally/shared/model';

import type { AnyDispatchInput, DispatchInput } from '@/lib/store/dispatch-types';

import { DEFAULT_NEW_CARD_SETS } from '../constants';
import { pendingCardSets } from './card-sets';
import { pendingSetsOf } from './feed-order';

// The card commands of "+ exercise" and "Replace" (requirements "Пропуск и замена", decision of
// 7 Dec 2026): done sets are never replaced; a card with done sets keeps them, its pending
// sets are marked not done and the new card stands right after it, under one "Undo".

const K = COMMAND_KIND;
const ui = COMMAND_SOURCE.Ui;
type CardFields = Omit<PayloadOf<typeof K.ReplaceExercise>['card'], 'workoutExerciseId' | 'sets'>;

const newCardFields = (exerciseId: string): CardFields => ({
  exerciseId,
  plannedPosition: null,
  status: WORKOUT_EXERCISE_STATUS.Pending,
  skippedAt: null,
  restSec: null,
  supersetGroupId: null,
  note: null,
});

/** AddExercise of a new card with `count` pending rows at `position`. */
export const addCardInput = (args: {
  readonly workoutId: string;
  readonly exerciseId: string;
  readonly position: number;
  readonly unit: WeightUnit;
  readonly count?: number;
  readonly replacedFrom?: string;
}): DispatchInput<typeof K.AddExercise> => ({
  kind: K.AddExercise,
  source: ui,
  payload: ({ newId }) => ({
    workoutExerciseId: newId(),
    workoutId: args.workoutId,
    position: args.position,
    replacedFromExerciseId: args.replacedFrom ?? null,
    ...newCardFields(args.exerciseId),
    sets: [...pendingCardSets(newId, args.count ?? DEFAULT_NEW_CARD_SETS, args.unit)],
  }),
});

/** "Replace" as one gesture: ReplaceExercise, or the new card after it + MarkSetsNotDone. */
export const replaceInputs = (
  card: WorkoutExercise,
  sets: readonly WorkoutSet[],
  exerciseId: string,
  unit: WeightUnit,
): readonly AnyDispatchInput[] => {
  // Any done set (a warm-up too) is never replaced; the new card gets the rows left (min. one).
  const pending = pendingSetsOf(sets);
  const count = Math.max(1, pending.length);
  if (!sets.some((set) => set.status === SET_STATUS.Done)) {
    const replace: DispatchInput<typeof K.ReplaceExercise> = {
      kind: K.ReplaceExercise,
      source: ui,
      payload: ({ newId }) => ({
        workoutExerciseId: card.id,
        card: {
          workoutExerciseId: newId(),
          ...newCardFields(exerciseId),
          sets: [...pendingCardSets(newId, count, unit)],
        },
      }),
    };
    return [replace];
  }
  const add = addCardInput({
    workoutId: card.workoutId,
    exerciseId,
    position: card.position + 1,
    unit,
    count,
    replacedFrom: card.exerciseId,
  });
  if (pending.length === 0) return [add];
  const mark: DispatchInput<typeof K.MarkSetsNotDone> = {
    kind: K.MarkSetsNotDone,
    source: ui,
    payload: { workoutExerciseId: card.id, setIds: pending.map((set) => set.id) },
  };
  return [add, mark];
};
