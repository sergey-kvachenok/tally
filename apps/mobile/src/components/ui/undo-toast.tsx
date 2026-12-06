import { Pressable, Text, View } from 'react-native';

import { useTheme } from '@/lib/theme/use-theme';

type Props = {
  readonly message: string;
  readonly testID: string;
  /** The action ("Undo"); omitted for a toast that only informs. */
  readonly action?: { readonly label: string; readonly onPress: () => void };
};

/** Bottom toast with an optional action; the host owns its lifetime. S3 restyles it. */
export const UndoToast = ({ message, testID, action }: Props) => {
  const { theme } = useTheme();
  return (
    <View
      testID={testID}
      accessibilityLiveRegion="polite"
      style={{
        position: 'absolute',
        left: theme.spacing.md,
        right: theme.spacing.md,
        bottom: theme.spacing.xl,
        minHeight: theme.touch.minDp,
        borderRadius: theme.radii.card,
        backgroundColor: theme.colors.surfaceRaised,
        flexDirection: 'row',
        alignItems: 'center',
        paddingLeft: theme.spacing.md,
      }}
    >
      <Text
        style={{
          flex: 1,
          color: theme.colors.text,
          fontFamily: theme.fonts.regular,
          fontSize: theme.type.label,
        }}
      >
        {message}
      </Text>
      {action ? (
        <Pressable
          testID={`${testID}-action`}
          accessibilityRole="button"
          accessibilityLabel={action.label}
          onPress={action.onPress}
          style={{
            minHeight: theme.touch.minDp,
            minWidth: theme.touch.minDp,
            justifyContent: 'center',
            paddingHorizontal: theme.spacing.md,
          }}
        >
          <Text
            style={{
              color: theme.colors.accent,
              fontFamily: theme.fonts.semiBold,
              fontSize: theme.type.label,
            }}
          >
            {action.label}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
};
