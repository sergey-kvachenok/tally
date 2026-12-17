import { describe, expect, it } from 'vitest';

import { parsePreviewParams } from './preview-params';

describe('parsePreviewParams', () => {
  it('reads the scenario, theme and mode', () => {
    expect(parsePreviewParams('?s=unsaved&theme=night&mode=dark')).toEqual({
      scenario: 'unsaved',
      theme: 'night',
      mode: 'dark',
    });
  });

  it('falls back to the base scenario in the default theme, light', () => {
    expect(parsePreviewParams('?s=nope&theme=neon')).toEqual({
      scenario: 'base',
      theme: 'chalk',
      mode: 'light',
    });
  });
});
