import { COLOR_SCHEME } from '@tally/shared/model';
import { describe, expect, it } from 'vitest';

import { contrastRatio } from './contrast';
import { THEMES } from './themes';
import { MIN_TEXT_CONTRAST } from './tokens';

const TEXT_ON_SURFACE_PAIRS = ['background', 'surface', 'surfaceRaised'] as const;

describe('theme palettes', () => {
  for (const theme of Object.values(THEMES)) {
    for (const scheme of Object.values(COLOR_SCHEME)) {
      const p = theme.colors[scheme];
      it(`${theme.name}/${scheme}: text and secondary text read on every surface`, () => {
        for (const surface of TEXT_ON_SURFACE_PAIRS) {
          expect(contrastRatio(p.text, p[surface]), `text/${surface}`).toBeGreaterThanOrEqual(
            MIN_TEXT_CONTRAST,
          );
          expect(
            contrastRatio(p.textSecondary, p[surface]),
            `textSecondary/${surface}`,
          ).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
        }
      });
      it(`${theme.name}/${scheme}: what a chosen thing carries, success and warning read against their ground`, () => {
        expect(contrastRatio(p.onAccent, p.accent)).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
        expect(contrastRatio(p.onAccentIcon, p.accent)).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
        expect(contrastRatio(p.onAccentSecondary, p.accentSecondary)).toBeGreaterThanOrEqual(
          MIN_TEXT_CONTRAST,
        );
        expect(contrastRatio(p.success, p.background)).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
        expect(contrastRatio(p.warning, p.background)).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
        expect(contrastRatio(p.onWarning, p.warning)).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
      });
      it(`${theme.name}/${scheme}: the toast's text and action read on the toast`, () => {
        expect(contrastRatio(p.onToast, p.toast)).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
        expect(contrastRatio(p.toastAction, p.toast)).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
      });
    }
  }
});
