import { MESSAGE_KEY } from '@tally/shared/i18n';
import { type Tab, tabScreenTestId } from '@tally/shared/model';

import { BodyText, Screen, TitleText } from '@/components/ui';
import { useMessages } from '@/lib/i18n/use-messages';
import { TAB_TITLE } from '@/lib/navigation/tab-titles';

type Props = { readonly tab: Tab };

/** Placeholder of a tab until its screen is built; keeps every tab themed and localized. */
export const StubScreen = ({ tab }: Props) => {
  const t = useMessages();
  return (
    <Screen testID={tabScreenTestId(tab)}>
      <TitleText>{t(TAB_TITLE[tab])}</TitleText>
      <BodyText secondary>{t(MESSAGE_KEY.ScreenStub)}</BodyText>
    </Screen>
  );
};
