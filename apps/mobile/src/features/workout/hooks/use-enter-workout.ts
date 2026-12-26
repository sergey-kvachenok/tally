import { COMMAND_KIND, type PayloadOf } from '@tally/shared/commands';
import { MESSAGE_KEY, type MessageRef } from '@tally/shared/i18n';
import { FALLBACK_LOCALE } from '@tally/shared/model';
import { startSets } from '@tally/shared/workout';
import { useMemo } from 'react';

import { exerciseIn } from '@/features/library';
import type { DispatchInput } from '@/lib/store/dispatch-types';
import { dispatchGroup } from '@/lib/store/dispatcher-registry';
import { knowNoPastTimes, readPastTimes } from '@/lib/store/history-reader';
import { readCatalogEditSets, readNamedExercise, readOwnSets } from '@/lib/store/selectors';
import { showDone } from '@/lib/store/show-message';
import { readAppState, readShownCatalog } from '@/lib/store/use-app-store';
import { useGesture } from '@/lib/store/use-gesture';

import { openOtherCard } from './open-other-card';

type NewExercise = PayloadOf<typeof COMMAND_KIND.CreateExercise>;
type Card = PayloadOf<typeof COMMAND_KIND.AddWorkoutExercise>;
type Entry = DispatchInput<typeof COMMAND_KIND.AddWorkoutExercise>;

/**
 * The card of an exercise as the library has it at this moment. The numbers it starts with are chosen here,
 * by the gesture, and the command writes these: decisions/commands.md, "A workout is written by its gestures".
 */
const cardOf = (workoutId: string, exerciseId: string, newId: () => string): Card => {
  const state = readAppState((now) => now);
  const named = readNamedExercise(state, exerciseId);
  const library =
    named.exerciseId === null
      ? readCatalogEditSets(state, exerciseId)
      : readOwnSets(state, exerciseId);
  const exercise = exerciseIn(readShownCatalog() ?? [], state, exerciseId, FALLBACK_LOCALE);
  // Its history cannot be asked for then, which is not the same as «never done»: nothing is written.
  if (exercise === undefined)
    throw new Error(`the screen does not know the exercise ${exerciseId}`);
  const past = readPastTimes(exerciseId, exercise);
  return {
    id: newId(),
    workoutId,
    ...named,
    sets: [...startSets({ past, library }, newId)],
  };
};

/**
 * How an exercise enters a workout (requirements 5.5): at its end, open, and with a message. False when
 * it could not, which is said.
 */
export const useEnterWorkout = (workoutId: string) => {
  const gesture = useGesture();
  return useMemo(() => {
    const enter = (id: string, message: MessageRef, write: (entry: Entry) => boolean): boolean => {
      let cardId = '';
      const isWritten = write({
        kind: COMMAND_KIND.AddWorkoutExercise,
        // Made when its turn comes: in a group the command before it has created the exercise by then.
        payload: ({ newId }) => {
          const card = cardOf(workoutId, id, newId);
          cardId = card.id;
          return card;
        },
      });
      if (!isWritten) return false;
      openOtherCard(workoutId, cardId);
      showDone(message);
      return true;
    };
    return {
      /** One of the library. */
      add: (id: string, name: string): boolean =>
        enter(id, { key: MESSAGE_KEY.ToastWorkoutAdded, params: { name } }, gesture),
      /** A new one, created in the library in the same gesture: both are written, or neither. */
      create: (exercise: NewExercise): boolean =>
        enter(
          exercise.id,
          { key: MESSAGE_KEY.ToastWorkoutCreated, params: { name: exercise.name } },
          (entry) => {
            knowNoPastTimes(exercise.id, exercise);
            const created = { kind: COMMAND_KIND.CreateExercise, payload: exercise };
            return dispatchGroup([created, entry], { undoable: false }).every(({ ok }) => ok);
          },
        ),
    };
  }, [gesture, workoutId]);
};
