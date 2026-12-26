import { WORKOUT_TEST_ID, type WorkoutSet } from '@tally/shared/model';
import { isDone } from '@tally/shared/workout';
import { View } from 'react-native';

import { Icon, ICON, UiText } from '@/components/ui';
import type { SetFieldLook } from '@/features/exercise';
import { useLocale } from '@/lib/i18n/use-messages';
import { useTheme } from '@/lib/theme/use-theme';

import { setText } from '../lib/set-text';
import { FoldArrow } from './fold-arrow';

const SEPARATOR = ' · ';

const DoneSet = ({ text }: { readonly text: string }) => {
  const { theme } = useTheme();
  const { chip } = theme.layout.workout.line;
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: chip.gap,
        paddingHorizontal: chip.side,
        borderRadius: chip.radius,
        backgroundColor: theme.colors.accentSecondary,
      }}
    >
      <Icon name={ICON.Check} color={theme.colors.onAccentSecondary} size="inText" />
      <UiText size="setLine" weight="semiBold" tone="onAccentSecondary">
        {text}
      </UiText>
    </View>
  );
};

type Props = {
  readonly sets: readonly WorkoutSet[];
  readonly looks: readonly SetFieldLook[];
};

/** All sets of an exercise in one line, a check on the done ones, and the arrow that spreads them out. */
export const SetsLine = ({ sets, looks }: Props) => {
  const locale = useLocale();
  const { line } = useTheme().theme.layout.workout;
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: line.gap,
        minHeight: line.minHeight,
        paddingTop: line.top,
        paddingRight: line.right,
        paddingLeft: line.left,
      }}
    >
      <View
        testID={WORKOUT_TEST_ID.Line}
        style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' }}
      >
        {sets.map((set, index) => {
          const text = setText(looks, set, locale);
          return (
            <View key={set.id} style={{ flexDirection: 'row', alignItems: 'center' }}>
              {isDone(set) ? (
                <DoneSet text={text} />
              ) : (
                <UiText size="setLine" weight="semiBold" tone="textSecondary">
                  {text}
                </UiText>
              )}
              {index === sets.length - 1 ? null : (
                <UiText size="setLine" weight="semiBold" tone="textSecondary">
                  {SEPARATOR}
                </UiText>
              )}
            </View>
          );
        })}
      </View>
      <FoldArrow isOpen={false} tone="text" />
    </View>
  );
};
