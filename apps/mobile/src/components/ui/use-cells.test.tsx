import { Dimensions } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { mount, type Mounted } from '@/testing/render-harness';

import { Segments } from './segments';

// Rule of mobile-app.md: a system font of 200% must not break the layout. A bar of segments that no
// longer fits one line takes more.

let m: Mounted;
const SEGMENTS = ['a', 'b', 'c', 'd', 'e'].map((value) => ({
  value,
  label: value,
  icon: 'plus' as const,
}));

afterEach(() => {
  m.unmount();
  vi.restoreAllMocks();
});

const basisAt = (width: number, fontScale: number) => {
  vi.spyOn(Dimensions, 'get').mockReturnValue({ width, height: 800, scale: 2, fontScale });
  m = mount(
    <Segments
      segments={SEGMENTS}
      selected="b"
      onChoose={() => undefined}
      testIdOf={(value) => value}
    />,
  );
  const segment = m.container.querySelector('[data-testid="b"]');
  expect(segment?.getAttribute('aria-selected')).toBe('true');
  return segment?.parentElement?.style.flexBasis;
};

describe('equal cells', () => {
  it.each([
    ['five in a line on a narrow phone', 360, 1, '19.99%'],
    ['three and two with a font of 150%', 360, 1.5, '33.32'],
    ['two and two and one with a font of 200%', 360, 2, '49.99%'],
    ['five in a line with a font smaller than the normal one', 360, 0.85, '19.99%'],
  ])('%s', (_, width, fontScale, basis) => {
    expect(basisAt(width, fontScale)).toContain(basis);
  });
});
