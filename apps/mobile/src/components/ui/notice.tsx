import { View, type ViewStyle } from 'react-native';

import { useTheme } from '@/lib/theme/use-theme';

import { Icon } from './icon';
import type { IconName } from './icon-shapes';
import { inactiveLabel } from './inactive-label';
import { TapArea } from './tap-area';
import { UiText } from './ui-text';

export type NoticeAction = {
  readonly label: string;
  readonly onPress: () => void;
  readonly testID: string;
};

type Props = {
  readonly icon: IconName;
  readonly text: string;
  readonly actions: readonly NoticeAction[];
  /** What is missing for the actions; they are inactive and it is said under them. */
  readonly reason: string | null;
  readonly testID: string;
  /** The room around it. */
  readonly style?: ViewStyle | undefined;
};

/** A raised box: what is wrong, and small buttons for what the user can do about it. */
export const Notice = ({ icon, text, actions, reason, testID, style }: Props) => {
  const { theme } = useTheme();
  const { notice } = theme.layout;
  const { size, line } = theme.type.notice;
  const between = notice.actions.gap / 2;
  return (
    <View
      testID={testID}
      style={[
        {
          flexDirection: 'row',
          gap: notice.gap,
          paddingVertical: notice.padding,
          paddingHorizontal: notice.side,
          borderRadius: notice.radius,
          backgroundColor: theme.colors.surfaceRaised,
        },
        style,
      ]}
    >
      <View style={{ marginTop: notice.iconTop }}>
        <Icon name={icon} color={theme.colors.text} size="value" />
      </View>
      <View style={{ flex: 1 }}>
        <UiText size="notice" weight="semiBold">
          {text}
        </UiText>
        <View
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            gap: notice.actions.gap,
            marginTop: notice.actions.top,
          }}
        >
          {actions.map((action) => (
            <TapArea
              key={action.testID}
              testID={action.testID}
              accessibilityLabel={
                reason === null ? action.label : inactiveLabel(action.label, reason)
              }
              onPress={action.onPress}
              disabled={reason !== null}
              drawnHeight={size * line + 2 * notice.actions.padding}
              room={{ left: between, right: between }}
              style={{
                paddingHorizontal: notice.actions.side,
                borderRadius: theme.radii.chip,
                backgroundColor: theme.colors.accent,
                opacity: reason === null ? 1 : theme.opacity.inactive,
              }}
            >
              <UiText size="notice" weight="bold" tone="onAccent">
                {action.label}
              </UiText>
            </TapArea>
          ))}
        </View>
        {reason === null ? null : (
          <UiText
            size="notice"
            weight="semiBold"
            tone="textSecondary"
            style={{ marginTop: notice.reasonTop }}
          >
            {reason}
          </UiText>
        )}
      </View>
    </View>
  );
};
