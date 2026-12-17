import { THEME_MODE, THEME_NAME } from '@tally/shared/model';
import { describe, expect, it } from 'vitest';

import { parsePreviewParams } from './preview-params';
import { previewSearch, previewSelection } from './preview-query';

describe('parsePreviewParams', () => {
  it('reads the theme and mode', () => {
    expect(parsePreviewParams('?theme=night&mode=dark')).toEqual({
      theme: 'night',
      mode: 'dark',
    });
  });

  it('reads every selection the screenshot script asks for', () => {
    for (const mode of Object.values(THEME_MODE)) {
      for (const theme of Object.values(THEME_NAME)) {
        expect(parsePreviewParams(previewSearch(previewSelection(theme, mode)))).toEqual({
          theme,
          mode,
        });
      }
    }
  });

  it('falls back to the default theme, light', () => {
    expect(parsePreviewParams('?theme=neon')).toEqual({
      theme: 'chalk',
      mode: 'light',
    });
  });
});
