import { Dimensions } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { LAYOUT } from '@/lib/theme/tokens';
import { mount, type Mounted } from '@/testing/render-harness';

import { LabelRow } from './label-row';

let m: Mounted;
afterEach(() => {
  m.unmount();
  vi.restoreAllMocks();
});

describe('a label with no room for one line beside its control', () => {
  it.each([
    ['is broken into lines', 'Дистанция, км', 1, { flexBasis: '88px', minWidth: '0px' }],
    [
      'of one word stays whole over it',
      'Powtórzenia',
      1,
      { flexBasis: '', minWidth: `${88 - LAYOUT.row.labelInGap}px` },
    ],
    [
      'stays whole over it with a font of 200%',
      'Дистанция, км',
      2,
      { flexBasis: '', minWidth: '' },
    ],
  ])('%s', (_, text, fontScale, { flexBasis, minWidth }) => {
    vi.spyOn(Dimensions, 'get').mockReturnValue({ width: 390, height: 800, scale: 2, fontScale });
    m = mount(
      <LabelRow testID="row" label={text} labelLeast={88}>
        {null}
      </LabelRow>,
    );
    const label = m.container.querySelector<HTMLElement>('[data-testid="row"] > *');
    expect(label?.style.flexBasis).toBe(flexBasis);
    expect(label?.style.minWidth).toBe(minWidth);
  });
});
