import { describe, expect, it } from 'vitest';

import { parsePreviewParams } from './preview-params';

describe('parsePreviewParams', () => {
  it('reads the theme and mode', () => {
    expect(parsePreviewParams('?theme=night&mode=dark')).toEqual({
      theme: 'night',
      mode: 'dark',
    });
  });

  it('falls back to the default theme, light', () => {
    expect(parsePreviewParams('?theme=neon')).toEqual({
      theme: 'chalk',
      mode: 'light',
    });
  });
});
