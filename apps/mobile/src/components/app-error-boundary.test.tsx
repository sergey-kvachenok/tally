import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { mount, type Mounted } from '@/testing/render-harness';

import { AppErrorBoundary, ERROR_SCREEN_TEST_ID } from './app-error-boundary';

// The root layout's ErrorBoundary: a render that threw becomes "Something went wrong" with
// "Try again" (locale ru in render tests), and the error goes to the sink as kind render.

const logged = vi.fn();
let m: Mounted;

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(logged);
});

afterEach(() => {
  m.unmount();
  vi.restoreAllMocks();
  logged.mockReset();
});

const byTestId = (id: string): HTMLElement | null =>
  m.container.querySelector(`[data-testid="${id}"]`);

describe('AppErrorBoundary', () => {
  it('shows the error screen, reports the error and retries on "Try again"', () => {
    const retry = vi.fn(() => Promise.resolve());
    m = mount(<AppErrorBoundary error={new Error('boom')} retry={retry} />);
    expect(byTestId(ERROR_SCREEN_TEST_ID)?.textContent).toContain('Что-то пошло не так');
    expect(logged).toHaveBeenCalledWith('[tally] render: a render threw: boom');
    const button = byTestId(`${ERROR_SCREEN_TEST_ID}-retry`);
    expect(button?.textContent).toBe('Повторить');
    act(() => {
      button?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(retry).toHaveBeenCalledTimes(1);
  });
});
