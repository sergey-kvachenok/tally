import { setsShown, stepInUse } from '@tally/shared/exercise';
import { lastTimeMessage } from '@tally/shared/i18n';
import { WORKOUT_TEST_ID, type WorkoutExercise } from '@tally/shared/model';
import { type PastTime, setsInPlaces } from '@tally/shared/workout';
import { memo } from 'react';
import { View } from 'react-native';

import { Icon, ICON, NO_NUMBER, UiText } from '@/components/ui';
import type { SetFieldLook } from '@/features/exercise';
import { useFormatMessage } from '@/lib/i18n/use-format-message';
import { useLocale } from '@/lib/i18n/use-messages';
import { useRenderProbe } from '@/lib/perf/render-probe';
import { selectRunningWorkout } from '@/lib/store/selectors';
import { useAppStore } from '@/lib/store/use-app-store';
import { useTheme } from '@/lib/theme/use-theme';

import { SET_SEPARATOR, setText } from '../lib/set-text';

type Props = {
  readonly card: WorkoutExercise;
  readonly last: PastTime;
  readonly looks: readonly SetFieldLook[];
};

/**
 * «Прошлый раз, 1 дек: 100×5 · 90×8» (requirements 5.2): the last finished workout with the exercise of the
 * card, its numbers in the units of the card, «—» for a set that was not done. A number that changes under it does not draw it again.
 */
export const LastTime = memo(function LastTime({ card, last, looks }: Props) {
  useRenderProbe('LastTime');
  const locale = useLocale();
  const format = useFormatMessage();
  const { theme } = useTheme();
  const today = useAppStore((state) => selectRunningWorkout(state)?.localDay);
  if (today === undefined) return null;
  const { weightUnit, distanceUnit } = card;
  const units = { weightUnit, weightStep: stepInUse(card), distanceUnit };
  const sets = setsInPlaces(setsShown(card, last.sets, units))
    .map((set) => (set === null ? NO_NUMBER : setText(looks, set, locale)))
    .join(SET_SEPARATOR);
  const { side, bottom, gap } = theme.layout.workout.lastTime;
  return (
    <View
      testID={WORKOUT_TEST_ID.LastTime}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap,
        paddingHorizontal: side,
        paddingBottom: bottom,
      }}
    >
      {/* In a view of its own the text alone gives way. */}
      <View>
        <Icon name={ICON.History} color={theme.colors.textSecondary} size="line" />
      </View>
      <UiText size="caption" tone="textSecondary" style={{ flexShrink: 1 }}>
        {format(lastTimeMessage(last.localDay, today, sets))}
      </UiText>
    </View>
  );
});
