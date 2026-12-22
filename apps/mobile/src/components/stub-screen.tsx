import { MESSAGE_KEY } from '@tally/shared/i18n';
import { type Tab, tabScreenTestId } from '@tally/shared/model';
import type { ReactNode } from 'react';
import { View } from 'react-native';

import { Screen, UiText } from '@/components/ui';
import { useMessages } from '@/lib/i18n/use-messages';
import { TAB_TITLE } from '@/lib/navigation/tab-titles';
import { useTheme } from '@/lib/theme/use-theme';

type Props = {
  readonly tab: Tab;
  /** What the tab already shows above the placeholder. */
  readonly children?: ReactNode;
};

/** Placeholder of a tab until its screen is built; keeps every tab themed and localized. */
export const StubScreen = ({ tab, children }: Props) => {
  const t = useMessages();
  const { theme } = useTheme();
  return (
    <Screen testID={tabScreenTestId(tab)} title={t(TAB_TITLE[tab])}>
      {children}
      <View style={{ paddingHorizontal: theme.layout.header.left }}>
        <UiText tone="textSecondary">{t(MESSAGE_KEY.ScreenStub)}</UiText>
      </View>
    </Screen>
  );
};
