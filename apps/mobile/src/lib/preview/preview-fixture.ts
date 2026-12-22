import { TABLE_NAME } from '@tally/shared/model';
import { makeSettings, type MemorySeed } from '@tally/shared/testing';

import { detectLocale } from '../i18n/use-messages';
import type { SyncStatus } from '../store/app-state';
import type { PreviewParams } from './preview-params';
import { PREVIEW_SYNC, type PreviewSync } from './preview-query';

/** The rows a preview starts from: the settings row that picks its theme and mode; the language is the browser's. */
export const previewSeed = (params: PreviewParams): MemorySeed => ({
  [TABLE_NAME.UserSettings]: [
    makeSettings({ theme: params.theme, themeMode: params.mode, locale: detectLocale() }),
  ],
});

const REFUSED: Partial<SyncStatus> = { refused: 1, pending: 3, isStalled: true };

/** What the store says of the sync in each state a preview may show. */
export const PREVIEW_SYNC_STATUS: Readonly<Record<PreviewSync, Partial<SyncStatus>>> = {
  [PREVIEW_SYNC.Sent]: {},
  [PREVIEW_SYNC.Refused]: REFUSED,
  [PREVIEW_SYNC.RefusedOffline]: { ...REFUSED, isOnline: false },
};
