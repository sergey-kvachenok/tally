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

/** The sets before the open one or after it, as sheets of paper under it of which the edges are seen. */
export const SetPages = ({ sets, side, testID }: Props) => {
  const { theme } = useTheme();
  const { border, setList, workout } = theme.layout;
  const { radius } = setList.open;
  const { most, height, seen, step } = workout.pages;
  const c = theme.colors;
  const isBefore = side === 'before';
  const hidden = height - seen;
  return (
    <View testID={testID} style={{ flexDirection: isBefore ? 'column-reverse' : 'column' }}>
      {sets.slice(0, most).map((set, index) => (
        <View
          key={set.id}
          style={{
            height,
            marginHorizontal: (index + 1) * step,
            borderWidth: border,
            borderColor: c.textSecondary,
            backgroundColor: isDone(set) ? c.accentSecondary : c.background,
            zIndex: -index,
            ...(isBefore
              ? { marginBottom: -hidden, borderTopLeftRadius: radius, borderTopRightRadius: radius }
              : {
                  marginTop: -hidden,
                  borderBottomLeftRadius: radius,
                  borderBottomRightRadius: radius,
                }),
          }}
        />
      ))}
    </View>
  );
};
