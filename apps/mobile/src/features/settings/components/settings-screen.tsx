import { TAB, tabScreenTestId } from '@tally/shared/model';

import { FormScroll, Screen } from '@/components/ui';
import { useMessages } from '@/lib/i18n/use-messages';
import { TAB_TITLE } from '@/lib/navigation/tab-titles';
import { selectSettings } from '@/lib/store/selectors';
import { useAppStore } from '@/lib/store/use-app-store';
import { useTheme } from '@/lib/theme/use-theme';

import type { SettingRow } from '../constants';
import { useOpenFold } from '../hooks/use-open-fold';
import { AccountSection } from './account-section';
import { AppSettings } from './app-settings';
import { WorkoutSettings } from './workout-settings';

/** The «Настройки» tab (requirements 8): every setting is a folded row, one open at a time. */
export const SettingsScreen = () => {
  const t = useMessages();
  const { theme } = useTheme();
  const settings = useAppStore(selectSettings);
  const fold = useOpenFold<SettingRow>();
  const { top, side, bottom, gap } = theme.layout.content;
  return (
    <Screen testID={tabScreenTestId(TAB.Settings)} title={t(TAB_TITLE[TAB.Settings])}>
      <FormScroll
        contentContainerStyle={{
          gap,
          paddingTop: top,
          paddingHorizontal: side,
          paddingBottom: bottom,
        }}
      >
        {/* No row before the runtime has read the settings: a guessed value would be shown. */}
        {settings === null ? null : (
          <>
            <AppSettings settings={settings} fold={fold} />
            <WorkoutSettings settings={settings} fold={fold} />
            <AccountSection />
          </>
        )}
      </FormScroll>
    </Screen>
  );
};
