import { type MessageKey, MESSAGE_KEY } from '@tally/shared/i18n';

import { Footer, FormScroll, PrimaryButton, Screen, UiText } from '@/components/ui';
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
  const { top, bottom } = theme.layout.content;
  return (
    <Screen testID={testID} title={t(titleKey)}>
      <FormScroll
        contentContainerStyle={{
          paddingTop: top,
          paddingHorizontal: theme.layout.header.left,
          paddingBottom: bottom,
        }}
        footer={
          <Footer>
            <PrimaryButton
              label={t(MESSAGE_KEY.Retry)}
              onPress={onRetry}
              testID={`${testID}-retry`}
            />
          </Footer>
        }
      >
        {detail === undefined ? null : (
          <UiText tone="textSecondary" testID={`${testID}-detail`}>
            {detail}
          </UiText>
        )}
      </FormScroll>
    </Screen>
  );
};
