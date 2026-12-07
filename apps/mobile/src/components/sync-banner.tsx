import {
  MESSAGE_KEY,
  type MessageKey,
  type MessageRef,
  type PluralWords,
  pluralWordKey,
} from '@tally/shared/i18n';

import { useCallback, useState } from 'react';

import { type BannerAction, StatusBanner } from '@/components/ui';
import { useFormatMessage } from '@/lib/i18n/use-format-message';
import { detectLocale, type Translate, useMessages } from '@/lib/i18n/use-messages';
import { useRenderProbe } from '@/lib/perf/render-probe';
import {
  selectQuarantined,
  selectSyncBanner,
  SYNC_BANNER,
  type SyncBanner as BannerKind,
} from '@/lib/store/sync-banner';
import { useAppStore } from '@/lib/store/use-app-store';
import { appSyncErrorReporter, SYNC_ERROR_KIND } from '@/lib/sync/report-sync-error';
import { syncActions } from '@/lib/sync/sync-actions';

// The app shell's sync banner (decisions/offline.md): signed out with "Sign in again", the
// actions a rule refused with "Try again" and "Discard", or a queue that keeps failing. It
// reads two primitives of the store, so nothing else re-renders it.

export const SYNC_BANNER_TEST_ID = 'sync-banner';

const ACTIONS_WORD: PluralWords = {
  one: MESSAGE_KEY.ActionsOne,
  few: MESSAGE_KEY.ActionsFew,
  many: MESSAGE_KEY.ActionsMany,
  other: MESSAGE_KEY.ActionsOther,
};

const messageOf = (kind: BannerKind, count: number): MessageRef => {
  if (kind === SYNC_BANNER.SignedOut) return { key: MESSAGE_KEY.SyncSignedOut };
  if (kind === SYNC_BANNER.Retrying) return { key: MESSAGE_KEY.SyncRetrying };
  const actions = { key: pluralWordKey(detectLocale(), count, ACTIONS_WORD) };
  return { key: MESSAGE_KEY.SyncNotSaved, params: { count, actions } };
};

/** A tap that runs an action; the banner's buttons stay disabled until it settles. */
type Run = (action: () => Promise<void> | void) => () => void;

const actionsOf = (kind: BannerKind, t: Translate, run: Run): readonly BannerAction[] => {
  const action = (key: MessageKey, name: string, does: () => Promise<void> | void) => ({
    label: t(key),
    onPress: run(does),
    testID: `${SYNC_BANNER_TEST_ID}-${name}`,
  });
  if (kind === SYNC_BANNER.SignedOut) {
    return [action(MESSAGE_KEY.SignInAgain, 'sign-in', syncActions.signInAgain)];
  }
  if (kind === SYNC_BANNER.Retrying) return [];
  return [
    action(MESSAGE_KEY.Retry, 'retry', syncActions.retryUnsaved),
    action(MESSAGE_KEY.Discard, 'discard', syncActions.discardUnsaved),
  ];
};

export const SyncBanner = () => {
  useRenderProbe('SyncBanner');
  const kind = useAppStore(selectSyncBanner);
  const count = useAppStore(selectQuarantined);
  const t = useMessages();
  const format = useFormatMessage();
  const [busy, setBusy] = useState(false);
  const run = useCallback<Run>(
    (action) => () => {
      setBusy(true);
      // The buttons come back on every path, a throwing or rejecting action included.
      void Promise.resolve()
        .then(action)
        .catch((error: unknown) => {
          appSyncErrorReporter(SYNC_ERROR_KIND.BannerAction, String(error));
        })
        .finally(() => {
          setBusy(false);
        });
    },
    [],
  );
  if (kind === null) return null;
  return (
    <StatusBanner
      testID={SYNC_BANNER_TEST_ID}
      message={format(messageOf(kind, count))}
      actions={actionsOf(kind, t, run)}
      disabled={busy}
    />
  );
};
