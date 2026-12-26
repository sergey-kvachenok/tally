import type { SetField } from '@tally/shared/exercise';
import { WORKOUT_TEST_ID, type WorkoutExercise, type WorkoutSet } from '@tally/shared/model';
import { canBeDone } from '@tally/shared/workout';
import { type ComponentRef, type RefObject, useState } from 'react';
import { View } from 'react-native';

import { OpenSet, type SetFieldLook } from '@/features/exercise';
import { useAppStore } from '@/lib/store/use-app-store';

import { useSetGestures } from '../hooks/use-set-gestures';
import { selectBegunId } from '../lib/read-workout';
import { BegunReminder } from './begun-reminder';
import { DoneButton } from './done-button';

type Props = {
  readonly card: WorkoutExercise;
  readonly set: WorkoutSet;
  readonly index: number;
  readonly looks: readonly SetFieldLook[];
  readonly onOpenCard: (id: string) => void;
  /** What the screen brings into view when another set is opened, and when the sets are spread or stacked. */
  readonly frame: RefObject<ComponentRef<typeof View> | null>;
};

type Typing = { readonly field: SetField; readonly value: number | null };

/** The set whose turn it is: its numbers, and «Готово» once it can be done with them. */
export const CurrentSet = ({ card, set, index, looks, onOpenCard, frame }: Props) => {
  const { change, complete } = useSetGestures(card, set.id);
  const begunId = useAppStore((state) => selectBegunId(state, card.workoutId, card.id));
  // A number that is being typed counts before it is taken: «Готово» takes it.
  const [typing, setTyping] = useState<Typing | null>(null);
  const numbers = typing === null ? set : { ...set, [typing.field]: typing.value };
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
      >
        {begunId === null ? null : <BegunReminder id={begunId} onOpen={onOpenCard} />}
        <DoneButton isInactive={!canBeDone(card, numbers)} onPress={complete} />
      </OpenSet>
    </View>
  );
};
