import { THEME_MODE, THEME_NAME } from '@tally/shared/model';
import { describe, expect, it } from 'vitest';

import { parsePreviewParams } from './preview-params';
import { PREVIEW_SYNC, PREVIEW_WORKOUT, previewSearch, previewSelection } from './preview-query';

describe('parsePreviewParams', () => {
  it('reads the theme, the mode, the state of the sync and the workout', () => {
    expect(parsePreviewParams('?theme=night&mode=dark&sync=refused&workout=several')).toEqual({
      theme: 'night',
      mode: 'dark',
      sync: 'refused',
      workout: 'several',
    });
  });

  it('reads every selection the screenshot script asks for', () => {
    for (const mode of Object.values(THEME_MODE)) {
      for (const theme of Object.values(THEME_NAME)) {
        for (const sync of Object.values(PREVIEW_SYNC)) {
          for (const workout of Object.values(PREVIEW_WORKOUT)) {
            const search = previewSearch(previewSelection(theme, mode, sync, workout));
            expect(parsePreviewParams(search)).toEqual({ theme, mode, sync, workout });
          }
        }
      }
    }
  });

  it('falls back to the default theme, light, nothing to say of the sync, no workout', () => {
    expect(parsePreviewParams('?theme=neon')).toEqual({
      theme: 'chalk',
      mode: 'light',
      sync: 'sent',
      workout: 'none',
    });
  });
});
