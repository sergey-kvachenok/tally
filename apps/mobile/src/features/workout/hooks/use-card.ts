import type { SetsProgress } from '@tally/shared/i18n';
import type { WorkoutExercise, WorkoutSet } from '@tally/shared/model';
import { exerciseKeyOf } from '@tally/shared/model';
import { doneCount } from '@tally/shared/workout';

import { NO_NUMBER } from '@/components/ui';
import { useExerciseField } from '@/features/library';
import { useAppRows, useAppStore } from '@/lib/store/use-app-store';

import { readSets, selectCard } from '../lib/read-workout';

type CardRows = {
  readonly card: WorkoutExercise;
  readonly sets: readonly WorkoutSet[];
};

/** A card and its sets in their order; undefined once it is gone. */
export const useCard = (id: string): CardRows | undefined => {
  const card = useAppStore((state) => selectCard(state, id));
  const sets = useAppRows((state) => readSets(state, id));
  return card && { card, sets };
};

/** The name the exercise of a card has in the library now. */
export const useCardName = (id: string): string => {
  const key = useAppStore((state) => {
    const card = selectCard(state, id);
    return card === undefined ? null : exerciseKeyOf(card);
  });
  return useExerciseField(key ?? '', 'name') ?? NO_NUMBER;
};

export const progressOf = (sets: readonly WorkoutSet[]): SetsProgress => ({
  done: doneCount(sets),
  count: sets.length,
});
