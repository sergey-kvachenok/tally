import { makeSettings, type MemorySeed } from '@tally/shared/testing';

import type { PreviewParams } from './preview-params';

/** The rows a preview starts from: the settings row that picks its theme and mode. */
export const previewSeed = (params: PreviewParams): MemorySeed => ({
  user_settings: [makeSettings({ theme: params.theme, themeMode: params.mode })],
});
