import { MESSAGE_KEY } from '@tally/shared/i18n';
import { View } from 'react-native';

import { RefusedPlaque } from '@/components/refused-plaque';
import { Section, UiText } from '@/components/ui';
import { useMessages } from '@/lib/i18n/use-messages';
import { useTheme } from '@/lib/theme/use-theme';

import { UnsentLine } from './unsent-line';

/** «Аккаунт»: where the workouts are kept, and what has not reached it yet. */
export const AccountSection = () => {
  const t = useMessages();
  const { theme } = useTheme();
  return (
    <Section title={t(MESSAGE_KEY.SettingsAccount)}>
      <View style={{ gap: theme.layout.note.gap }}>
        <RefusedPlaque />
        <UiText size="caption" tone="textSecondary">
          {t(MESSAGE_KEY.AccountHint)}
        </UiText>
        <UnsentLine />
      </View>
    </Section>
  );
};
