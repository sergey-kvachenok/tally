import { type MessageKey, MESSAGE_KEY } from '@tally/shared/i18n';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PrimaryButton, Screen, UiText } from '@/components/ui';
import { useMessages } from '@/lib/i18n/use-messages';
import { useTheme } from '@/lib/theme/use-theme';

type Props = {
  readonly titleKey: MessageKey;
  /** The reason in plain words, when there is one worth showing. */
  readonly detail?: string;
  readonly onRetry: () => void;
  readonly testID: string;
};

/** A full screen for a failure the app cannot work around: what happened, and "Try again". */
export const FailureScreen = ({ titleKey, detail, onRetry, testID }: Props) => {
  const t = useMessages();
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Screen testID={testID} title={t(titleKey)}>
      <View
        style={[
          styles.content,
          {
            paddingHorizontal: theme.layout.header.left,
            paddingBottom: insets.bottom + theme.spacing.lg,
          },
        ]}
      >
        {detail === undefined ? null : (
          <UiText tone="textSecondary" testID={`${testID}-detail`}>
            {detail}
          </UiText>
        )}
        <View style={styles.spacer} />
        <PrimaryButton label={t(MESSAGE_KEY.Retry)} onPress={onRetry} testID={`${testID}-retry`} />
      </View>
    </Screen>
  );
};

const styles = StyleSheet.create({ content: { flex: 1 }, spacer: { flex: 1 } });
