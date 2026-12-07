import { View } from 'react-native';

import { useTheme } from '@/lib/theme/use-theme';

const ROWS = 3;
const COLUMNS = 2;

/** The drag grip: six dots in two columns (never mistaken for "⋯"). Decorative. */
export const GripIcon = ({ color }: { readonly color: string }) => {
  const { theme } = useTheme();
  const { dot, gap } = theme.layout.grip;
  return (
    <View accessible={false} style={{ flexDirection: 'row', gap }}>
      {Array.from({ length: COLUMNS }, (_, c) => (
        <View key={c} style={{ gap }}>
          {Array.from({ length: ROWS }, (__, r) => (
            <View
              key={r}
              style={{ width: dot, height: dot, borderRadius: dot, backgroundColor: color }}
            />
          ))}
        </View>
      ))}
    </View>
  );
};
