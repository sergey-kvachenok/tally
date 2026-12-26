import { WORKOUT_TEST_ID, type WorkoutSet } from '@tally/shared/model';
import { isDone } from '@tally/shared/workout';
import { View } from 'react-native';

import { Icon, ICON, UiText } from '@/components/ui';
import type { SetFieldLook } from '@/features/exercise';
import { useLocale } from '@/lib/i18n/use-messages';
import { useTheme } from '@/lib/theme/use-theme';

import { setText } from '../lib/set-text';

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

/** All sets of an exercise in one line, a check on the done ones. */
export const SetsLine = ({ sets, looks }: Props) => {
  const locale = useLocale();
  const { setList, workout } = useTheme().theme.layout;
  const { line } = workout;
  return (
    <View
      testID={WORKOUT_TEST_ID.Line}
      style={{
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignContent: 'center',
        alignItems: 'center',
        minHeight: line.minHeight,
        marginHorizontal: -setList.open.outside,
        marginBottom: line.bottom,
        paddingTop: line.top,
        paddingRight: line.right,
        paddingLeft: line.left,
      }}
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
  );
};
