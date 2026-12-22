import { TAB, tabScreenTestId } from '@tally/shared/model';
import { KeyboardAvoidingView, ScrollView, StyleSheet } from 'react-native';

import { Screen } from '@/components/ui';
import { useMessages } from '@/lib/i18n/use-messages';
import { TAB_TITLE } from '@/lib/navigation/tab-titles';
import { selectSettings } from '@/lib/store/selectors';
import { useAppStore } from '@/lib/store/use-app-store';
import { useTheme } from '@/lib/theme/use-theme';

import type { SettingRow } from '../constants';
import { useOpenFold } from '../hooks/use-open-fold';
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
      <KeyboardAvoidingView behavior="padding" style={styles.fill}>
        <ScrollView
          style={styles.fill}
          keyboardShouldPersistTaps="handled"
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
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
};

const styles = StyleSheet.create({ fill: { flex: 1 } });
