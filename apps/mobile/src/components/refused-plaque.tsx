import { MESSAGE_KEY, refusedMessage, WAIT_REASON } from '@tally/shared/i18n';
import { SYNC_TEST_ID } from '@tally/shared/model';

import { ICON, Notice } from '@/components/ui';
import { useFormatMessage } from '@/lib/i18n/use-format-message';
import { useMessages } from '@/lib/i18n/use-messages';
import { useRenderProbe } from '@/lib/perf/render-probe';
import { discardRefusedChanges, retryRefusedChanges } from '@/lib/runtime/refusal-registry';
import { useTheme } from '@/lib/theme/use-theme';
import { selectRefused, selectUnreachable } from '@/lib/store/selectors';
import { useAppStore } from '@/lib/store/use-app-store';

const NEEDS = {
  [WAIT_REASON.Network]: MESSAGE_KEY.RefusedNeedsNetwork,
  [WAIT_REASON.Session]: MESSAGE_KEY.RefusedNeedsSignIn,
} as const;

type Props = {
  /** It begins a screen, so it brings its own room; in a section the section's gaps hold. */
  readonly isFirstOnScreen?: boolean;
};

/**
 * The plaque of a change the server did not accept (requirements 8), on «Сегодня» and in «Аккаунт»;
 * nothing while there is none. Both its actions need the server.
 */
export const RefusedPlaque = ({ isFirstOnScreen = false }: Props) => {
  useRenderProbe('RefusedPlaque');
  const t = useMessages();
  const format = useFormatMessage();
  const { content, notice } = useTheme().theme.layout;
  const count = useAppStore(selectRefused);
  const unreachable = useAppStore(selectUnreachable);
  if (count === 0) return null;
  return (
    <Notice
      testID={SYNC_TEST_ID.Refused}
      style={
        isFirstOnScreen
          ? {
              marginTop: content.top + notice.top,
              marginHorizontal: content.side,
              marginBottom: notice.bottom,
            }
          : undefined
      }
      icon={ICON.Warning}
      text={format(refusedMessage(count))}
      reason={unreachable === null ? null : t(NEEDS[unreachable])}
      actions={[
        {
          label: t(MESSAGE_KEY.Retry),
          onPress: retryRefusedChanges,
          testID: SYNC_TEST_ID.RefusedRetry,
        },
        {
          label: t(MESSAGE_KEY.Discard),
          onPress: discardRefusedChanges,
          testID: SYNC_TEST_ID.RefusedDiscard,
        },
      ]}
    />
  );
};
