import { memo } from 'react';
import { View } from 'react-native';

import { useTheme } from '@/lib/theme/use-theme';

// Icons drawn from views (the same in every font): ▶ start, ✕ close, trash, ⋯ more, ‹ back.
// An icon says nothing to TalkBack: the button around it carries the label.

export const ICON = {
  Play: 'play',
  Close: 'close',
  Trash: 'trash',
  More: 'more',
  Back: 'back',
} as const;
export type IconName = (typeof ICON)[keyof typeof ICON];

type Props = { readonly name: IconName; readonly color: string };

const Stroke = ({ color, rotate }: { readonly color: string; readonly rotate: string }) => {
  const { theme } = useTheme();
  const { size, stroke } = theme.layout.icon;
  return (
    <View
      style={{
        position: 'absolute',
        width: size,
        height: stroke,
        borderRadius: stroke,
        backgroundColor: color,
        transform: [{ rotate }],
      }}
    />
  );
};

const Dots = ({ color }: { readonly color: string }) => {
  const { theme } = useTheme();
  const { dot } = theme.layout.icon;
  const style = { width: dot, height: dot, borderRadius: dot, backgroundColor: color };
  return (
    <View style={{ flexDirection: 'row', gap: dot - 1 }}>
      <View style={style} />
      <View style={style} />
      <View style={style} />
    </View>
  );
};

const Shape = ({ name, color }: Props) => {
  const { theme } = useTheme();
  const { size, stroke } = theme.layout.icon;
  const half = size / 2;
  switch (name) {
    case ICON.Play:
      return (
        <View
          style={{
            marginLeft: half / 3,
            borderLeftWidth: size * 0.8,
            borderTopWidth: half,
            borderBottomWidth: half,
            borderLeftColor: color,
            borderTopColor: 'transparent',
            borderBottomColor: 'transparent',
          }}
        />
      );
    case ICON.Close:
      return (
        <>
          <Stroke color={color} rotate="45deg" />
          <Stroke color={color} rotate="-45deg" />
        </>
      );
    case ICON.Trash:
      return (
        <View style={{ alignItems: 'center' }}>
          <View
            style={{ width: size, height: stroke, backgroundColor: color, marginBottom: stroke }}
          />
          <View
            style={{
              width: size * 0.7,
              height: size * 0.75,
              borderWidth: stroke,
              borderTopWidth: 0,
              borderColor: color,
              borderBottomLeftRadius: stroke,
              borderBottomRightRadius: stroke,
            }}
          />
        </View>
      );
    case ICON.More:
      return <Dots color={color} />;
    case ICON.Back:
      return (
        <View
          style={{
            width: half,
            height: half,
            marginLeft: half / 2,
            borderLeftWidth: stroke,
            borderBottomWidth: stroke,
            borderColor: color,
            transform: [{ rotate: '45deg' }],
          }}
        />
      );
    default:
      return null;
  }
};

/** A drawn icon centred in a size × size box. */
export const Icon = memo(function Icon({ name, color }: Props) {
  const { theme } = useTheme();
  const { size } = theme.layout.icon;
  return (
    <View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}
    >
      <Shape name={name} color={color} />
    </View>
  );
});
