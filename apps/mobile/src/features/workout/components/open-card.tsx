import { isOnlySet, stepInUse } from '@tally/shared/exercise';
import {
  exerciseKeyOf,
  WORKOUT_TEST_ID,
  type WorkoutExercise,
  type WorkoutSet,
} from '@tally/shared/model';
import { isDone } from '@tally/shared/workout';
import type { ComponentRef, RefObject } from 'react';
import { View } from 'react-native';

import { UiText } from '@/components/ui';
import { AddSetButton, SetList, useSetLooks } from '@/features/exercise';
import { readLastTime } from '@/lib/store/history-reader';
import { useTheme } from '@/lib/theme/use-theme';

import { useOpenPage } from '../hooks/use-open-page';
import { useStackGestures } from '../hooks/use-stack-gestures';
import { CurrentSet } from './current-set';
import { FoldButton } from './fold-button';
import { LastTime } from './last-time';
import { SetDots } from './set-dots';
import { StackedSets } from './stacked-sets';

type Props = {
  readonly name: string;
  readonly card: WorkoutExercise;
  readonly sets: readonly WorkoutSet[];
  readonly onOpenCard: (id: string) => void;
  /** Of the open set. */
  readonly frame: RefObject<ComponentRef<typeof View> | null>;
};

/**
 * The open exercise (requirements 5.2): its open set as the top page of a stack, or spread out, a row per
 * set in the list the form of an exercise has. Once every set is done it is spread, until one of them is
 * opened.
 */
export const OpenCard = ({ name, card, sets, onOpenCard, frame }: Props) => {
  const { title, top, side, bottom } = useTheme().theme.layout.workout.open;
  const { weightUnit, distanceUnit } = card;
  const looks = useSetLooks(card, { weightUnit, weightStep: stepInUse(card), distanceUnit });
  // As the card opens, so that spreading its sets out reads nothing; it is known when the exercise just entered.
  const last = readLastTime(exerciseKeyOf(card) ?? '', card);
  const { setId, isSpread } = useOpenPage(card.workoutId, card.id);
  const { spread, fold, openAt, add } = useStackGestures(card);
  const at = sets.findIndex(({ id }) => id === setId);
  const set = sets[at];
  const page =
    set === undefined ? null : (
      // Another set is another gesture: nothing typed or held goes over to it.
      <CurrentSet
        key={set.id}
        card={card}
        set={set}
        index={at}
        looks={looks}
        isOnly={isOnlySet(sets)}
        onOpenCard={onOpenCard}
        frame={frame}
      />
    );
  return (
    <View
      style={{
        paddingTop: top,
        paddingHorizontal: side,
        paddingBottom: bottom,
        // Without it a phone draws the sheets under the ground of the card: there a view with a ground
        // does not keep the order of its children to itself. The web does, so only a phone shows it.
        isolation: 'isolate',
      }}
    >
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: title.gap,
          // As high as with the buttons that come beside the name (steps 11a, 11b).
          minHeight: title.top + title.minHeight + title.bottom,
          paddingTop: title.top,
          paddingBottom: title.bottom,
          paddingLeft: title.left,
        }}
      >
        <UiText size="openCard" weight="heading" heading style={{ flex: 1, minWidth: 0 }}>
          {name}
        </UiText>
        <SetDots sets={sets} />
      </View>
      {isSpread ? (
        <>
          {last === null ? null : <LastTime card={card} last={last} looks={looks} />}
          <SetList
            testID={WORKOUT_TEST_ID.Rows}
            sets={sets}
            looks={looks}
            open={at}
            isDone={isDone}
            onOpen={openAt}
          >
            {page}
          </SetList>
          <AddSetButton testID={WORKOUT_TEST_ID.Rows} sets={sets} open={at} onPress={add} />
          {page === null ? null : <FoldButton onPress={fold} />}
        </>
      ) : (
        <StackedSets sets={sets} at={at} looks={looks} onSpread={spread}>
          {page}
        </StackedSets>
      )}
    </View>
  );
};
