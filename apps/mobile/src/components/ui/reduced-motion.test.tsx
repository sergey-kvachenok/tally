import { act } from 'react';
import { AccessibilityInfo } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { setReducedMotion } from '@/testing/reduced-motion';
import { mount, type Mounted } from '@/testing/render-harness';

import { useIsMotionReduced } from './reduced-motion';

const Probe = () => String(useIsMotionReduced());
let m: Mounted;
const said = () => m.container.textContent;
const answered = () => act(() => Promise.resolve());

afterEach(() => {
  m.unmount();
  vi.restoreAllMocks();
});

describe('whether motion is reduced', () => {
  it('is not known until the phone answers, and follows the setting', async () => {
    const change = setReducedMotion(false);
    m = mount(<Probe />);
    expect(said()).toBe('null');
    await answered();
    expect(said()).toBe('false');
    change(true);
    expect(said()).toBe('true');
    change(false);
    expect(said()).toBe('false');
  });

  it('a change that comes before the answer is not undone by it', async () => {
    const change = setReducedMotion(false);
    m = mount(<Probe />);
    change(true);
    await answered();
    expect(said()).toBe('true');
  });

  it('a phone that cannot say is taken to be asked', async () => {
    setReducedMotion(false);
    const asked = vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled');
    asked.mockRejectedValue(new Error('no answer'));
    m = mount(<Probe />);
    await answered();
    expect(said()).toBe('true');
  });
});
