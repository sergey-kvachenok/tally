import { act } from 'react';
import { expect, it } from 'vitest';

import { mount } from '@/testing/render-harness';

import { useSteadyEnd } from './use-steady-end';

it('the content reaches at least to the end of what was in sight when the last scroll ended', () => {
  const scrollTo = (y: number) =>
    ({
      nativeEvent: { contentOffset: { x: 0, y }, layoutMeasurement: { width: 360, height: 300 } },
    }) as Parameters<ReturnType<typeof useSteadyEnd>['onEnd']>[0];
  const Probe = () => {
    const { minHeight, onEnd } = useSteadyEnd();
    return (
      <>
        <output>{minHeight}</output>
        <button
          onClick={() => {
            onEnd(scrollTo(420));
          }}
        />
        <button
          onClick={() => {
            onEnd(scrollTo(0));
          }}
        />
      </>
    );
  };
  const m = mount(<Probe />);
  const said = () => m.container.querySelector('output')?.textContent;
  const [down, up] = m.container.querySelectorAll('button');
  expect(said()).toBe('0');
  act(() => down?.click());
  expect(said()).toBe('720');
  act(() => up?.click());
  expect(said()).toBe('300');
  m.unmount();
});
