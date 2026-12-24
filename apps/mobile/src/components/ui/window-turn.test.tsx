import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { mount, type Mounted } from '@/testing/render-harness';

// The order of the events only: whether Android then shows the keyboard, a device says.

const native = vi.hoisted(() => {
  const handlers: Record<string, () => void> = {};
  const addEventListener = (event: string, handler: () => void) => {
    handlers[event] = handler;
    return { remove: () => undefined };
  };
  return { handlers, addEventListener };
});
vi.mock('react-native', async (original) => ({
  ...(await original<object>()),
  Platform: { OS: 'android' },
  AppState: { addEventListener: native.addEventListener },
}));

const { useWindowTurn } = await import('./window-turn');

const onShown = vi.fn();
const Probe = ({ hasField }: { readonly hasField: boolean }) => {
  const { isVisible, onShow } = useWindowTurn(hasField, onShown);
  return `${isVisible ? 'shown' : 'waits'}${onShow === onShown ? ', asks Modal' : ''}`;
};
const tell = (event: 'focus' | 'blur') => {
  act(() => native.handlers[event]?.());
};

let m: Mounted;
const said = () => m.container.textContent;
beforeEach(() => {
  tell('focus');
  onShown.mockReset();
});
afterEach(() => {
  m.unmount();
});

describe('a window with a field', () => {
  it('is shown at once, and is ready when the window of the app has lost the focus', () => {
    m = mount(<Probe hasField />);
    expect(said()).toBe('shown');
    expect(onShown).not.toHaveBeenCalled();
    tell('blur');
    expect(onShown).toHaveBeenCalledOnce();
  });

  it('after another window waits until the app has the focus again', () => {
    tell('blur');
    m = mount(<Probe hasField />);
    expect(said()).toBe('waits');
    tell('focus');
    expect(said()).toBe('shown');
    expect(onShown).not.toHaveBeenCalled();
    tell('blur');
    expect(said()).toBe('shown');
    expect(onShown).toHaveBeenCalledOnce();
  });
});

it('a window without a field waits for nothing', () => {
  tell('blur');
  m = mount(<Probe hasField={false} />);
  expect(said()).toBe('shown, asks Modal');
});
