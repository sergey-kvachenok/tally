import { stepInUse } from '@tally/shared/exercise';
import { WORKOUT_TEST_ID, type WorkoutExercise, type WorkoutSet } from '@tally/shared/model';
import type { ComponentRef, RefObject } from 'react';
import { View } from 'react-native';

import { UiText } from '@/components/ui';
import { useSetLooks } from '@/features/exercise';
import { useAppStore } from '@/lib/store/use-app-store';
import { useTheme } from '@/lib/theme/use-theme';

import { selectOpenSetId } from '../lib/read-workout';
import { CurrentSet } from './current-set';
import { SetDots } from './set-dots';
import { SetPages } from './set-pages';
import { SetsLine } from './sets-line';

type Props = {
  readonly name: string;
  readonly card: WorkoutExercise;
  readonly sets: readonly WorkoutSet[];
  readonly onOpenCard: (id: string) => void;
  /** Of the open set. */
  readonly frame: RefObject<ComponentRef<typeof View> | null>;
};

/**
 * The open exercise (requirements 5.2): the set whose turn it is, the edges of the others around it and
 * all of them in one line. Once every set is done only the line is left.
 */
export const OpenCard = ({ name, card, sets, onOpenCard, frame }: Props) => {
  const { title, top, side, bottom } = useTheme().theme.layout.workout.open;
  const { weightUnit, distanceUnit } = card;
  const looks = useSetLooks(card, { weightUnit, weightStep: stepInUse(card), distanceUnit });
  const setId = useAppStore((state) => selectOpenSetId(state, card.workoutId, card.id));
  const at = sets.findIndex(({ id }) => id === setId);
  const set = sets[at];
  const isLineShown = set === undefined || sets.length > 1;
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
      {set === undefined ? null : (
        <>
          {at === 0 ? null : (
            <SetPages
              testID={WORKOUT_TEST_ID.PagesBefore}
              side="before"
              sets={sets.slice(0, at).reverse()}
            />
          )}
          {/* Another set is another gesture: nothing typed or held goes over to it. */}
          <CurrentSet
            key={set.id}
            card={card}
            set={set}
            index={at}
            looks={looks}
            onOpenCard={onOpenCard}
            frame={frame}
          />
          {at === sets.length - 1 ? null : (
            <SetPages testID={WORKOUT_TEST_ID.PagesAfter} side="after" sets={sets.slice(at + 1)} />
          )}
        </>
      )}
      {isLineShown ? <SetsLine sets={sets} looks={looks} /> : null}
    </View>
  );
};
