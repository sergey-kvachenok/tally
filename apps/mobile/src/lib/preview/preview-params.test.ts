import { THEME_MODE, THEME_NAME } from '@tally/shared/model';
import { describe, expect, it } from 'vitest';

import { parsePreviewParams } from './preview-params';
import { PREVIEW_SYNC, previewSearch, previewSelection } from './preview-query';

describe('parsePreviewParams', () => {
  it('reads the theme, the mode and the state of the sync', () => {
    expect(parsePreviewParams('?theme=night&mode=dark&sync=refused')).toEqual({
      theme: 'night',
      mode: 'dark',
      sync: 'refused',
    });
  });

  it('reads every selection the screenshot script asks for', () => {
    for (const mode of Object.values(THEME_MODE)) {
      for (const theme of Object.values(THEME_NAME)) {
        for (const sync of Object.values(PREVIEW_SYNC)) {
          const search = previewSearch(previewSelection(theme, mode, sync));
          expect(parsePreviewParams(search)).toEqual({ theme, mode, sync });
        }
      }
    }
  });

  it('falls back to the default theme, light, nothing to say of the sync', () => {
    expect(parsePreviewParams('?theme=neon')).toEqual({
      theme: 'chalk',
      mode: 'light',
      sync: 'sent',
    });
  });
});
