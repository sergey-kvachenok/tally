import { CHANGES, MESSAGE_KEY, WILL_BE_SENT } from '@tally/shared/i18n';
import { View } from 'react-native';

import { Icon, ICON, UiText } from '@/components/ui';
import { useFormatMessage } from '@/lib/i18n/use-format-message';
import { useRenderProbe } from '@/lib/perf/render-probe';
import { selectUnsent } from '@/lib/store/selectors';
import { useAppStore } from '@/lib/store/use-app-store';
import { useTheme } from '@/lib/theme/use-theme';

/** «Не отправлено: …»: how many changes wait after a sending failed; nothing before that. */
export const UnsentLine = () => {
  useRenderProbe('UnsentLine');
  const format = useFormatMessage();
  const { theme } = useTheme();
  const count = useAppStore(selectUnsent);
  if (count === 0) return null;
  const params = {
    count,
    changes: { count, word: CHANGES },
    willBeSent: { count, word: WILL_BE_SENT },
  };
  return (
    <View
      testID="unsent"
      style={{ flexDirection: 'row', alignItems: 'center', gap: theme.layout.note.iconGap }}
    >
      <Icon name={ICON.Clock} color={theme.colors.textSecondary} size="line" />
      <UiText size="caption" tone="textSecondary" style={{ flex: 1 }}>
        {format({ key: MESSAGE_KEY.SyncNotSent, params })}
      </UiText>
    </View>
  );
};
