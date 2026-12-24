import { MESSAGE_KEY } from '@tally/shared/i18n';
import { type Tab, tabScreenTestId } from '@tally/shared/model';
import { View } from 'react-native';

import { Screen, UiText } from '@/components/ui';
import { useMessages } from '@/lib/i18n/use-messages';
import { TAB_TITLE } from '@/lib/navigation/tab-titles';
import { useTheme } from '@/lib/theme/use-theme';

type Props = { readonly tab: Tab };

/** Placeholder of a tab until its screen is built; keeps every tab themed and localized. */
export const StubScreen = ({ tab }: Props) => {
  const t = useMessages();
  const { theme } = useTheme();
  return (
    <Screen testID={tabScreenTestId(tab)} title={t(TAB_TITLE[tab])}>
      <View style={{ paddingHorizontal: theme.layout.header.left }}>
        <UiText tone="textSecondary">{t(MESSAGE_KEY.ScreenStub)}</UiText>
      </View>
    </Screen>
  );
};
