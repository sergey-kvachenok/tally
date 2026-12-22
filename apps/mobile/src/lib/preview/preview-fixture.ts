import { TABLE_NAME } from '@tally/shared/model';
import { makeSettings, type MemorySeed } from '@tally/shared/testing';

import { detectLocale } from '../i18n/use-messages';
import type { PreviewParams } from './preview-params';

/** The rows a preview starts from: the settings row that picks its theme and mode; the language is the browser's. */
export const previewSeed = (params: PreviewParams): MemorySeed => ({
  [TABLE_NAME.UserSettings]: [
    makeSettings({ theme: params.theme, themeMode: params.mode, locale: detectLocale() }),
  ],
});
