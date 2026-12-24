import { setsDoneMessage } from '@tally/shared/i18n';
import type { WorkoutSet } from '@tally/shared/model';
import { isDone } from '@tally/shared/workout';
import { View } from 'react-native';

import { useFormatMessage } from '@/lib/i18n/use-format-message';
import { useTheme } from '@/lib/theme/use-theme';

import { progressOf } from '../hooks/use-card';

/** A dot per set of an exercise, filled when it is done. */
export const SetDots = ({ sets }: { readonly sets: readonly WorkoutSet[] }) => {
  const format = useFormatMessage();
  const { theme } = useTheme();
  const { size, gap, maxWidth } = theme.layout.workout.dots;
  const c = theme.colors;
  return (
    <View
      accessible
      accessibilityLabel={format(setsDoneMessage(progressOf(sets)))}
      style={{ flexDirection: 'row', flexWrap: 'wrap', gap, maxWidth }}
    >
      {sets.map((set) => (
        <View
          key={set.id}
          style={{
            width: size,
            height: size,
            borderWidth: theme.layout.border,
            borderRadius: size / 2,
            borderColor: isDone(set) ? c.text : c.textSecondary,
            backgroundColor: isDone(set) ? c.accentSecondary : undefined,
          }}
        />
      ))}
    </View>
  );
};
