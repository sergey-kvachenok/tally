import { act, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { layOut, measured } from '@/testing/layout';
import { mount, type Mounted } from '@/testing/render-harness';
import { gesturesOn } from '@/testing/screen-gestures';

import { FittedNumber } from './fitted-number';
import { NumberField } from './number-field';

// Requirements 4.6 «Длинное число видно целиком». jsdom lays nothing out: here every sign is 0.6 of the
// text size wide (`sign`), and what holds the text is 60 px wide.

const PLACE = 60;
let sign = 0.6;
let m: Mounted;

const sizeOf = (element: Element): number => Number.parseFloat(getComputedStyle(element).fontSize);

beforeEach(() => {
  sign = 0.6;
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
    this: HTMLElement,
  ) {
    const text = this.firstElementChild;
    const isLine = text !== null && text.childElementCount === 0 && text.textContent !== '';
    const width = isLine ? text.textContent.length * sizeOf(text) * sign : PLACE;
    return { width } as DOMRect;
  });
});
afterEach(() => {
  m.unmount();
  vi.restoreAllMocks();
});

const Field = () => {
  const [text, setText] = useState('60');
  return (
    <NumberField
      testID="field"
      accessibilityLabel="Weight"
      value={text}
      onChangeText={setText}
      placeholder="—"
      onLeave={() => true}
      keyboardType="decimal-pad"
    />
  );
};
const { byTestId, typeIn } = gesturesOn(() => m.container);
const drawn = (text: string): number => {
  m = mount(<FittedNumber text={text} tone="text" />);
  const found = [...m.container.querySelectorAll('*')].find(
    (each) => each.childElementCount === 0 && each.textContent === text,
  );
  if (found === undefined) throw new Error('no number');
  return sizeOf(found);
};

describe('a number wider than its place', () => {
  it('is smaller in a column by just what it takes', () => {
    // 60 / (7 signs x 0.6) = 14.28
    expect(drawn('9999,99')).toBe(14.2);
  });

  it('keeps the full size when it fits', () => {
    expect(drawn('60')).toBe(19);
  });

  it('is smaller in a field while it is typed, and grows back', () => {
    m = mount(<Field />);
    const full = sizeOf(byTestId('field'));
    typeIn('field', '−9999,99');
    // 60 / (8 signs x 0.6) = 12.5
    expect(sizeOf(byTestId('field'))).toBe(12.5);
    typeIn('field', '9');
    expect([full, sizeOf(byTestId('field'))]).toEqual([22, 22]);
  });
});

it('a field centres its number without `textAlign` until it is typed in, so that a swipe on it scrolls', () => {
  m = mount(<Field />);
  const look = () => {
    const { textAlign, paddingLeft } = getComputedStyle(byTestId('field'));
    return [textAlign, Number.parseFloat(paddingLeft)];
  };
  const [align, room] = look();
  expect(align).toBe('left');
  // (60 - 2 signs x 22 x 0.6) / 2
  expect(room).toBeCloseTo(16.8);
  act(() => {
    byTestId('field').focus();
  });
  expect(look()).toEqual(['center', 0]);
  act(() => {
    byTestId('field').blur();
  });
  expect(look()).toEqual([align, room]);
});

it('a number whose font comes later is in the middle all the same', async () => {
  const layOutAgain = layOut(() => ({ width: PLACE, height: 20 }));
  sign = 0.4;
  m = mount(<Field />);
  const room = () => Number.parseFloat(getComputedStyle(byTestId('field')).paddingLeft);
  await measured();
  expect(room()).toBeCloseTo(21.2);
  sign = 0.6;
  layOutAgain();
  await measured();
  expect(room()).toBeCloseTo(16.8);
});

it('a number whose font comes later is seen whole all the same', async () => {
  const layOutAgain = layOut(() => ({ width: PLACE, height: 20 }));
  sign = 0.4;
  // 7 signs x 19 x 0.4 = 53.2
  expect(drawn('9999,99')).toBe(19);
  await measured();
  sign = 0.6;
  layOutAgain();
  await measured();
  const number = [...m.container.querySelectorAll('*')].find(
    (each) => each.childElementCount === 0 && each.textContent === '9999,99',
  );
  expect(number === undefined ? null : sizeOf(number)).toBe(14.2);
});
