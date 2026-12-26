import { setsDoneMessage } from '@tally/shared/i18n';
import type { WorkoutSet } from '@tally/shared/model';
import { View } from 'react-native';

import { useFormatMessage } from '@/lib/i18n/use-format-message';
import { useTheme } from '@/lib/theme/use-theme';

import { progressOf } from '../lib/read-workout';

/** A dot per set of an exercise, as many filled from the left as there are done sets (requirements 5.2). */
export const SetDots = ({ sets }: { readonly sets: readonly WorkoutSet[] }) => {
  const format = useFormatMessage();
  const { theme } = useTheme();
  const { size, gap, maxWidth } = theme.layout.workout.dots;
  const c = theme.colors;
  const progress = progressOf(sets);
  return (
    <View
      accessible
      accessibilityLabel={format(setsDoneMessage(progress))}
      style={{ flexDirection: 'row', flexWrap: 'wrap', gap, maxWidth }}
    >
      {sets.map((set, index) => (
        <View
          key={set.id}
          style={{
            width: size,
            height: size,
            borderWidth: theme.layout.border,
            borderRadius: size / 2,
            borderColor: index < progress.done ? c.text : c.textSecondary,
            backgroundColor: index < progress.done ? c.accentSecondary : undefined,
          }}
        />
      ))}
    </View>
  );
};
