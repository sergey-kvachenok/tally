import type { WorkoutSet } from '@tally/shared/model';
import { isDone } from '@tally/shared/workout';
import { View } from 'react-native';

import { useTheme } from '@/lib/theme/use-theme';

type Props = {
  /** The other sets on one side of the open one, the nearest first. */
  readonly sets: readonly WorkoutSet[];
  readonly side: 'before' | 'after';
  readonly testID: string;
};

/** The edges of the sets that lie before the open one or after it, as pages of a stack. */
export const SetPages = ({ sets, side, testID }: Props) => {
  const { theme } = useTheme();
  const { border, workout } = theme.layout;
  const { most, height, step, radius, outside, above, overlap } = workout.pages;
  const c = theme.colors;
  const isBefore = side === 'before';
  return (
    // What the edges show, the dots and the line of the sets say.
    <View
      testID={testID}
      aria-hidden
      style={{
        flexDirection: isBefore ? 'column-reverse' : 'column',
        marginHorizontal: -outside,
        ...(isBefore ? { marginTop: above, marginBottom: -overlap } : { marginTop: -overlap }),
      }}
    >
      {sets.slice(0, most).map((set, index) => (
        <View
          key={set.id}
          style={{
            height,
            marginHorizontal: (index + 1) * step,
            borderWidth: border,
            borderColor: index === 0 ? c.text : c.textSecondary,
            backgroundColor: isDone(set) ? c.accentSecondary : c.surface,
            ...(isBefore
              ? { borderBottomWidth: 0, borderTopLeftRadius: radius, borderTopRightRadius: radius }
              : {
                  borderTopWidth: 0,
                  borderBottomLeftRadius: radius,
                  borderBottomRightRadius: radius,
                }),
          }}
        />
      ))}
    </View>
  );
};
