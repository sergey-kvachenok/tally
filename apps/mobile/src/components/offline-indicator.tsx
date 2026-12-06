import { MESSAGE_KEY } from '@tally/shared/i18n';

import { OfflineCloud } from '@/components/ui';
import { useMessages } from '@/lib/i18n/use-messages';
import { selectIsOffline, selectIsOfflineIndicatorOn } from '@/lib/store/selectors';
import { useAppStore } from '@/lib/store/use-app-store';

/** Header indicator: on while offline or while normal commands wait for the server. */
export const OfflineIndicator = () => {
  const t = useMessages();
  const visible = useAppStore(selectIsOfflineIndicatorOn);
  const offline = useAppStore(selectIsOffline);
  return (
    <OfflineCloud
      testID="offline-indicator"
      visible={visible}
      accessibilityLabel={t(offline ? MESSAGE_KEY.Offline : MESSAGE_KEY.SyncPending)}
    />
  );
};
