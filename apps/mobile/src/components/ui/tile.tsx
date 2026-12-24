import type { ReactNode } from 'react';
import { useWindowDimensions, View } from 'react-native';

import { useTheme } from '@/lib/theme/use-theme';

import { TapArea } from './tap-area';
import { UiText } from './ui-text';

type Props = {
  readonly name: string;
  /** Small, in the right top corner. */
  readonly corner?: string;
  readonly accessibilityLabel: string;
  readonly onPress: () => void;
  readonly testID: string;
  /** It adds one more of what the others are. */
  readonly isAdd?: boolean;
  /** The picture over the name. */
  readonly children: ReactNode;
};

/** A bordered tile that opens something: a picture over its name. */
export const Tile = ({
  name,
  corner,
  accessibilityLabel,
  onPress,
  testID,
  isAdd = false,
  children,
}: Props) => {
  const { theme } = useTheme();
  const { fontScale } = useWindowDimensions();
  const { tile, border } = theme.layout;
  const { size, line } = theme.type.tile;
  return (
    <TapArea
      testID={testID}
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={{
        flexGrow: 1,
        justifyContent: isAdd ? 'center' : 'flex-start',
        alignItems: 'center',
        gap: tile.gap,
        paddingTop: tile.top,
        paddingHorizontal: tile.side,
        paddingBottom: tile.bottom,
        borderWidth: border,
        borderStyle: isAdd ? 'dashed' : 'solid',
        borderColor: isAdd ? theme.colors.text : theme.colors.line,
        borderRadius: theme.radii.tile,
        backgroundColor: theme.colors.background,
      }}
      pressedStyle={{
        borderColor: theme.colors.text,
        transform: [{ scale: tile.pressedScale }],
      }}
    >
      {children}
      {/* The tiles of a line stay equal whether their names take one line or two. */}
      <View
        style={{ minHeight: tile.nameLines * size * line * fontScale, justifyContent: 'center' }}
      >
        <UiText size="tile" weight="bold" style={{ textAlign: 'center' }}>
          {name}
        </UiText>
      </View>
      {corner === undefined ? null : (
        <View style={{ position: 'absolute', top: tile.cornerTop, right: tile.cornerRight }}>
          <UiText size="tileCorner" weight="heading" tone="textSecondary">
            {corner}
          </UiText>
        </View>
      )}
    </TapArea>
  );
};
