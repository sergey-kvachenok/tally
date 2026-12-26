import { setsDoneMessage } from '@tally/shared/i18n';
import type { ExerciseType, WorkoutSet } from '@tally/shared/model';
import { isCardDone } from '@tally/shared/workout';

import { SignBox, TapArea, UiText } from '@/components/ui';
import { TYPE_ICON } from '@/features/library';
import { useFormatMessage } from '@/lib/i18n/use-format-message';
import { useTheme } from '@/lib/theme/use-theme';

import { progressOf } from '../lib/read-workout';
import { SetDots } from './set-dots';

type Props = {
  readonly name: string;
  readonly type: ExerciseType;
  readonly sets: readonly WorkoutSet[];
  readonly onPress: () => void;
  readonly testID: string;
};

/** An exercise that is not open, as a row without a frame: its sign, its name and how far it is; one that is finished is muted. */
export const ClosedCard = ({ name, type, sets, onPress, testID }: Props) => {
  const format = useFormatMessage();
  const { closed } = useTheme().theme.layout.workout;
  const isFinished = isCardDone(sets);
  return (
    <TapArea
      testID={testID}
      accessibilityLabel={`${name}, ${format(setsDoneMessage(progressOf(sets)))}`}
      onPress={onPress}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'flex-start',
        gap: closed.gap,
        minHeight: closed.minHeight,
        paddingVertical: closed.vertical,
        paddingHorizontal: closed.side,
      }}
    >
      <SignBox sign={isFinished ? 'done' : TYPE_ICON[type]} />
      <UiText
        size="item"
        weight="bold"
        tone={isFinished ? 'textSecondary' : 'text'}
        style={{ flex: 1, minWidth: 0 }}
      >
        {name}
      </UiText>
      <SetDots sets={sets} />
    </TapArea>
  );
};
