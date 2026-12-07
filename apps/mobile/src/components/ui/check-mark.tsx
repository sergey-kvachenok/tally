import { View } from 'react-native';

import { useTheme } from '@/lib/theme/use-theme';

type Props = { readonly color: string; readonly small?: boolean };

/** A check mark drawn from two strokes: the same in every font (a ✓ glyph is not). */
export const CheckMark = ({ color, small = false }: Props) => {
  const { theme } = useTheme();
  const { width, height, stroke } = small ? theme.layout.checkMarkSmall : theme.layout.checkMark;
  return (
    <View
      accessible={false}
      style={{
        width: width / 2,
        height: width,
        borderRightWidth: stroke,
        borderBottomWidth: stroke,
        borderColor: color,
        marginTop: -height / 2,
        transform: [{ rotate: '45deg' }],
      }}
    />
  );
};
