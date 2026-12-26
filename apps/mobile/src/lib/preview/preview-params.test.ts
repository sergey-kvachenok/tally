import { THEME_MODE, THEME_NAME } from '@tally/shared/model';
import { describe, expect, it } from 'vitest';

import { DATABASE_REFUSAL } from '../db/database-refused';
import { parsePreviewParams } from './preview-params';
import { PREVIEW_WORKOUT, previewSearch, previewSelection } from './preview-query';

describe('parsePreviewParams', () => {
  it('reads the theme, the mode, the workout and the database', () => {
    expect(parsePreviewParams('?theme=night&mode=dark&workout=several&database=damaged')).toEqual({
      theme: 'night',
      mode: 'dark',
      workout: 'several',
      database: 'damaged',
    });
  });

  it('reads every selection the screenshot script asks for', () => {
    for (const mode of Object.values(THEME_MODE)) {
      for (const theme of Object.values(THEME_NAME)) {
        for (const workout of Object.values(PREVIEW_WORKOUT)) {
          const search = previewSearch(previewSelection(theme, mode, workout));
          expect(parsePreviewParams(search)).toEqual({ theme, mode, workout, database: 'opens' });
        }
      }
    }
    for (const database of Object.values(DATABASE_REFUSAL)) {
      const selection = previewSelection('clay', 'light', PREVIEW_WORKOUT.None, database);
      expect(parsePreviewParams(previewSearch(selection)).database).toBe(database);
    }
  });

  it('falls back to the default theme, light, no workout, a database that opens', () => {
    expect(parsePreviewParams('?theme=neon')).toEqual({
      theme: 'chalk',
      mode: 'light',
      workout: 'none',
      database: 'opens',
    });
  });
});
