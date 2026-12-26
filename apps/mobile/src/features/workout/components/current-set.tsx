import { hasWeight, type SetField } from '@tally/shared/exercise';
import { WORKOUT_TEST_ID, type WorkoutExercise, type WorkoutSet } from '@tally/shared/model';
import { canBeDone, isDone } from '@tally/shared/workout';
import { type ComponentRef, type RefObject, useState } from 'react';
import { View } from 'react-native';

import { OpenSet, type SetFieldLook } from '@/features/exercise';
import { useAppStore } from '@/lib/store/use-app-store';

import { useSetGestures } from '../hooks/use-set-gestures';
import { selectBegunId } from '../lib/read-workout';
import { BegunReminder } from './begun-reminder';
import { CardWeightStep } from './card-weight-step';
import { DoneButton } from './done-button';

type Props = {
  readonly card: WorkoutExercise;
  readonly set: WorkoutSet;
  readonly index: number;
  readonly looks: readonly SetFieldLook[];
  /** The only set of its card stays. */
  readonly isOnly: boolean;
  readonly onOpenCard: (id: string) => void;
  /** What the screen brings into view when another set is opened, and when the sets are spread or stacked. */
  readonly frame: RefObject<ComponentRef<typeof View> | null>;
};

type Typing = { readonly field: SetField; readonly value: number | null };

/**
 * The open set: its numbers, the weight step of its exercise, and «Готово» once it can be done with them. A
 * done one is corrected: «Сохранить», and no number of it is left empty.
 */
export const CurrentSet = ({ card, set, index, looks, isOnly, onOpenCard, frame }: Props) => {
  const { change, complete, save, remove } = useSetGestures(card, set.id);
  const begunId = useAppStore((state) => selectBegunId(state, card.workoutId, card.id));
  // A number that is being typed counts before it is taken: «Готово» takes it.
  const [typing, setTyping] = useState<Typing | null>(null);
  const numbers = typing === null ? set : { ...set, [typing.field]: typing.value };
  const isSaving = isDone(set);
  return (
    // The edges of the other sets lie in its margins, and a tap there is theirs.
    <View ref={frame} collapsable={false} pointerEvents="box-none">
      <OpenSet
        testID={WORKOUT_TEST_ID.Set}
        set={set}
        index={index}
        looks={looks}
        onChange={({ field }, value) => change(field, value)}
        onTyping={(field, value) => {
          setTyping(value === undefined ? null : { field, value });
        }}
        isRequired={(field) => isSaving && !canBeDone(card, { ...set, [field]: null })}
        onRemove={isOnly ? undefined : remove}
      >
        {hasWeight(card) ? <CardWeightStep card={card} /> : null}
        {begunId === null || isSaving ? null : <BegunReminder id={begunId} onOpen={onOpenCard} />}
        <DoneButton
          isSaving={isSaving}
          isInactive={!canBeDone(card, numbers)}
          onPress={() => {
            if (isSaving) save(index + 1);
            else complete();
          }}
        />
      </OpenSet>
    </View>
  );
};
