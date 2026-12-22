import { afterEach, describe, expect, it } from 'vitest';

import { mount, type Mounted } from '@/testing/render-harness';

import { InactiveAction } from './inactive-action';

let m: Mounted;

afterEach(() => {
  m.unmount();
});

describe('InactiveAction', () => {
  // Requirements 1: shown inactive with the reason under it, not hidden.
  it('shows its reason under it and says it with the disabled button', () => {
    m = mount(<InactiveAction testID="sign-out" label="Выйти" reason="Нужна сеть, чтобы выйти" />);
    const button = m.container.querySelector('[data-testid="sign-out"]');
    expect(button?.getAttribute('aria-disabled')).toBe('true');
    expect(button?.getAttribute('aria-label')).toBe('Выйти. Нужна сеть, чтобы выйти');
    expect(button?.textContent).toBe('Выйти');
    expect(button?.nextElementSibling?.textContent).toBe('Нужна сеть, чтобы выйти');
  });
});
