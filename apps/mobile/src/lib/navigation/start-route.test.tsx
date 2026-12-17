import { describe, expect, it, vi } from 'vitest';

import { mount } from '@/testing/render-harness';

// The route file itself is under test (a deleted index route must fail here); test files stay
// out of app/, where expo-router would take them for routes.
// eslint-disable-next-line boundaries/dependencies -- see above
import StartRoute from '../../../app/index';

// A cold start opens "/": the index route must exist and send it to the first tab of the bar
// (today), never to expo-router's "Unmatched Route".

const redirected = vi.hoisted(() => ({ href: null as string | null }));

vi.mock('expo-router', () => ({
  Redirect: ({ href }: { href: string }) => {
    redirected.href = href;
    return null;
  },
}));

describe('the start route', () => {
  it('redirects to the Today tab', () => {
    const m = mount(<StartRoute />);
    expect(redirected.href).toBe('/(tabs)/today');
    m.unmount();
  });
});
