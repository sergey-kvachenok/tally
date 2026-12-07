import { describe, expect, it } from 'vitest';

import { parsePreviewParams } from './preview-params';

describe('parsePreviewParams', () => {
  it('reads the scenario, theme and mode', () => {
    expect(parsePreviewParams('?s=timed&theme=night&mode=dark')).toEqual({
      scenario: 'timed',
      theme: 'night',
      mode: 'dark',
      query: '',
    });
  });

  it('falls back to the feed in the default theme, light', () => {
    expect(parsePreviewParams('?s=nope&theme=neon')).toEqual({
      scenario: 'feed',
      theme: 'chalk',
      mode: 'light',
      query: '',
    });
  });
});
