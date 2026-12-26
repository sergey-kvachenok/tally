import { WORKOUT_TEST_ID } from '@tally/shared/model';
import { type ComponentRef, memo, type RefObject } from 'react';
import { View } from 'react-native';

import { useRenderProbe } from '@/lib/perf/render-probe';
import { useTheme } from '@/lib/theme/use-theme';

import { useCard, useCardName } from '../hooks/use-card';
import { ClosedCard } from './closed-card';
import { OpenCard } from './open-card';

type Props = {
  readonly id: string;
  /** Its place in the workout, for its testID. */
  readonly place: number;
  readonly isOpen: boolean;
  readonly onOpen: (id: string) => void;
  /** Of the open set. */
  readonly frame: RefObject<ComponentRef<typeof View> | null>;
};

/** An exercise of the workout. A number that changed or a set that was done renders only its card. */
export const WorkoutCard = memo(function WorkoutCard({ id, place, isOpen, onOpen, frame }: Props) {
  useRenderProbe('WorkoutCard');
  const { colors, layout, radii } = useTheme().theme;
  const rows = useCard(id);
  const name = useCardName(id);
  if (rows === undefined) return null;
  const { card, sets } = rows;
  const testID = WORKOUT_TEST_ID.card(place);
  if (!isOpen) {
    return (
      <ClosedCard
        testID={testID}
        name={name}
        type={card.type}
        sets={sets}
        onPress={() => {
          onOpen(id);
        }}
      />
    );
  }
  return (
    <View
      testID={testID}
      style={{
        marginVertical: layout.workout.open.outside,
        borderWidth: layout.border,
        borderColor: colors.line,
        borderRadius: radii.tile,
        backgroundColor: colors.background,
      }}
    >
      <OpenCard name={name} card={card} sets={sets} onOpenCard={onOpen} frame={frame} />
    </View>
  );
});
