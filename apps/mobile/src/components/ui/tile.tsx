import type { ReactNode } from 'react';
import { useWindowDimensions, View, type ViewStyle } from 'react-native';

import { useTheme } from '@/lib/theme/use-theme';

import { Icon } from './icon';
import { ICON } from './icon-shapes';
import { TapArea } from './tap-area';
import { UiText } from './ui-text';

/** It opens something, or it is dragged to another place (SortableList), which no tap does. */
type Use =
  | { readonly onPress: () => void; readonly drag?: never }
  | { readonly onPress?: never; readonly drag: 'resting' | 'lifted' };

type Props = Use & {
  readonly name: string;
  /** Small, in the right top corner. */
  readonly corner?: string;
  readonly accessibilityLabel: string;
  readonly testID: string;
  /** It adds one more of what the others are. */
  readonly isAdd?: boolean;
  /** The picture over the name. */
  readonly children: ReactNode;
};

/** A bordered tile: a picture over its name. */
export const Tile = ({
  name,
  corner,
  accessibilityLabel,
  onPress,
  drag,
  testID,
  isAdd = false,
  children,
}: Props) => {
  const { theme } = useTheme();
  const { fontScale } = useWindowDimensions();
  const { tile, border } = theme.layout;
  const { size, line } = theme.type.tile;
  const isDashed = isAdd || drag !== undefined;
  const style: ViewStyle = {
    flexGrow: 1,
    justifyContent: isAdd ? 'center' : 'flex-start',
    alignItems: 'center',
    gap: tile.gap,
    paddingTop: tile.top,
    paddingHorizontal: tile.side,
    paddingBottom: tile.bottom,
    borderWidth: border,
    borderStyle: isDashed ? 'dashed' : 'solid',
    borderColor: isDashed ? theme.colors.text : theme.colors.line,
    borderRadius: theme.radii.tile,
    backgroundColor: theme.colors.background,
  };
  const { lifted } = tile;
  const inside = (
    <>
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
    </>
  );
  if (drag === undefined)
    return (
      <TapArea
        testID={testID}
        accessibilityLabel={accessibilityLabel}
        onPress={onPress}
        style={style}
        pressedStyle={{
          borderColor: theme.colors.text,
          transform: [{ scale: tile.pressedScale }],
        }}
      >
        {inside}
      </TapArea>
    );
  return (
    <View
      testID={testID}
      accessible
      accessibilityLabel={accessibilityLabel}
      aria-selected={drag === 'lifted'}
      style={[
        style,
        drag === 'lifted'
          ? {
              transform: [{ scale: lifted.scale }],
              boxShadow: `0px ${lifted.shadowTop}px ${lifted.shadowBlur}px ${theme.colors.shadow}`,
            }
          : null,
      ]}
    >
      <View style={{ position: 'absolute', top: tile.gripTop, left: tile.gripLeft }}>
        <Icon name={ICON.Drag} color={theme.colors.textSecondary} size="end" />
      </View>
      {inside}
    </View>
  );
};
