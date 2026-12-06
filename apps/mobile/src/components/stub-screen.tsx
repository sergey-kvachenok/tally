import { type MessageKey, MESSAGE_KEY } from '@tally/shared/i18n';

import { BodyText, Screen, TitleText } from '@/components/ui';
import { useMessages } from '@/lib/i18n/use-messages';

type Props = { readonly titleKey: MessageKey; readonly testID: string };

/** Placeholder for a tab until its slice lands; keeps all four tabs themed and localized. */
export const StubScreen = ({ titleKey, testID }: Props) => {
  const t = useMessages();
  return (
    <Screen testID={testID}>
      <TitleText>{t(titleKey)}</TitleText>
      <BodyText secondary>{t(MESSAGE_KEY.ScreenStub)}</BodyText>
    </Screen>
  );
};
