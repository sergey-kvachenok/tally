import { Dimensions } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { mount, type Mounted } from '@/testing/render-harness';

import { LabelRow } from './label-row';

let m: Mounted;
afterEach(() => {
  m.unmount();
  vi.restoreAllMocks();
});

const LABEL = 'Дистанция, км';
const show = (label: string, fontScale = 1) => {
  vi.spyOn(Dimensions, 'get').mockReturnValue({ width: 390, height: 800, scale: 2, fontScale });
  m = mount(
    <LabelRow testID="row" label={label} labelLeast={75}>
      {null}
    </LabelRow>,
  );
  const box = m.container.querySelector<HTMLElement>('[data-testid="row"] > *');
  if (box === null) throw new Error('no label');
  return box;
};

describe('a label with no room for one line beside its control', () => {
  it.each([
    ['is broken into lines', LABEL, 1, { flexBasis: '75px', minWidth: '0px' }],
    ['of one word stays whole over it', 'Powtórzenia', 1, { flexBasis: '', minWidth: '75px' }],
    ['stays whole over it with a font of 200%', LABEL, 2, { flexBasis: '', minWidth: '' }],
  ])('%s', (_, text, fontScale, expected) => {
    const { flexBasis, minWidth, flexShrink } = show(text, fontScale).style;
    expect({ flexBasis, minWidth }).toEqual(expected);
    // A phone would forget the least width of a label that shrinks, and never put the control under it.
    expect(flexShrink).toBe('');
  });

  it('is broken between words only, and only its first word may run over its edge', () => {
    const [words] = show(LABEL).children;
    const [first, rest] = words?.children ?? [];
    expect([first?.textContent, rest?.textContent]).toEqual(['Дистанция,\u00A0', 'км']);
    // The line of the words is wider than the label, and what follows the first word gives that back.
    const over = Number.parseFloat((words as HTMLElement).style.marginRight);
    expect(over).toBeLessThan(0);
    expect(Number.parseFloat((rest as HTMLElement).style.marginRight)).toBe(-over);
  });

  it('is one label for a screen reader', () => {
    expect(show(LABEL).querySelector('[aria-label]')?.getAttribute('aria-label')).toBe(LABEL);
  });
});
