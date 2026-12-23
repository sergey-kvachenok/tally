import { Dimensions } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { mount, type Mounted } from '@/testing/render-harness';

import { LabelRow } from './label-row';

let m: Mounted;
afterEach(() => {
  m.unmount();
  vi.restoreAllMocks();
});

describe('a label with no room for one line beside its control', () => {
  it.each([
    ['is broken into lines', 1, '88px'],
    ['stays whole over the control with a font of 200%', 2, ''],
  ])('%s', (_, fontScale, basis) => {
    vi.spyOn(Dimensions, 'get').mockReturnValue({ width: 390, height: 800, scale: 2, fontScale });
    m = mount(
      <LabelRow testID="row" label="Дистанция, км" labelLeast={88}>
        {null}
      </LabelRow>,
    );
    const label = m.container.querySelector<HTMLElement>('[data-testid="row"] > *');
    expect(label?.style.flexBasis).toBe(basis);
  });
});
