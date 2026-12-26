import { THEME_MODE, THEME_NAME } from '@tally/shared/model';
import { describe, expect, it } from 'vitest';

import { parsePreviewParams } from './preview-params';
import { PREVIEW_WORKOUT, previewSearch, previewSelection } from './preview-query';

describe('parsePreviewParams', () => {
  it('reads the theme, the mode and the workout', () => {
    expect(parsePreviewParams('?theme=night&mode=dark&workout=several')).toEqual({
      theme: 'night',
      mode: 'dark',
      workout: 'several',
    });
  });

  it('reads every selection the screenshot script asks for', () => {
    for (const mode of Object.values(THEME_MODE)) {
      for (const theme of Object.values(THEME_NAME)) {
        for (const workout of Object.values(PREVIEW_WORKOUT)) {
          const search = previewSearch(previewSelection(theme, mode, workout));
          expect(parsePreviewParams(search)).toEqual({ theme, mode, workout });
        }
      }
    }
  });

  it('falls back to the default theme, light, no workout', () => {
    expect(parsePreviewParams('?theme=neon')).toEqual({
      theme: 'chalk',
      mode: 'light',
      workout: 'none',
    });
  });
});
