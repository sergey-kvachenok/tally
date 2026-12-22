import { unsentMessage } from '@tally/shared/i18n';
import { SYNC_TEST_ID } from '@tally/shared/model';
import { View } from 'react-native';

import { Icon, ICON, UiText } from '@/components/ui';
import { useFormatMessage } from '@/lib/i18n/use-format-message';
import { useRenderProbe } from '@/lib/perf/render-probe';
import { selectUnsent, selectWaitReason } from '@/lib/store/selectors';
import { useAppStore } from '@/lib/store/use-app-store';
import { useTheme } from '@/lib/theme/use-theme';

/** «Не отправлено: …»: how many changes wait after a sending failed, and for what; nothing before that. */
export const UnsentLine = () => {
  useRenderProbe('UnsentLine');
  const format = useFormatMessage();
  const { theme } = useTheme();
  const count = useAppStore(selectUnsent);
  const reason = useAppStore(selectWaitReason);
  if (count === 0) return null;
  return (
    <View
      testID={SYNC_TEST_ID.Unsent}
      style={{ flexDirection: 'row', alignItems: 'center', gap: theme.layout.note.iconGap }}
    >
      <Icon name={ICON.Clock} color={theme.colors.textSecondary} size="line" />
      <UiText size="caption" tone="textSecondary" style={{ flex: 1 }}>
        {format(unsentMessage(count, reason))}
      </UiText>
    </View>
  );
};
