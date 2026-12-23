import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { mount, type Mounted } from '@/testing/render-harness';
import { gesturesOn } from '@/testing/screen-gestures';

import { ConfirmSheet } from './confirm-sheet';
import { ICON } from './icon-shapes';

const onCancel = vi.fn();
const onPress = vi.fn();
let m: Mounted;

const show = (action: { readonly isWarning?: boolean; readonly reason?: string } = {}) => {
  m = mount(
    <ConfirmSheet
      testID="ask"
      title="Удалить «Жим»?"
      lines={[
        { icon: ICON.Trash, text: 'Навсегда' },
        { icon: ICON.History, text: 'История не потеряется' },
      ]}
      cancelLabel="Отмена"
      onCancel={onCancel}
      action={{ label: 'Удалить', onPress, ...action }}
    />,
  );
};
/** The sheet is a window of its own, outside the screen under it. */
const { byTestId: part, tap } = gesturesOn(() => document.body);

beforeEach(() => {
  onCancel.mockClear();
  onPress.mockClear();
});
afterEach(() => {
  m.unmount();
});

describe('ConfirmSheet', () => {
  it('asks its question and says what will happen, in a window TalkBack stays in', () => {
    show();
    expect(part('ask').textContent).toBe(
      'Удалить «Жим»?НавсегдаИстория не потеряетсяОтменаУдалить',
    );
    expect(m.container.contains(part('ask'))).toBe(false);
    expect(part('ask').closest('[aria-modal="true"]')).not.toBeNull();
    // The way out is said once: the screen beside the sheet is only for a finger.
    expect(part('ask-outside').closest('[aria-hidden="true"]')).not.toBeNull();
  });

  it('its action runs the action; the button, a tap beside it and back are the way out', () => {
    show();
    tap('ask-action');
    expect([onPress.mock.calls.length, onCancel.mock.calls.length]).toEqual([1, 0]);
    tap('ask-cancel');
    tap('ask-outside');
    act(() => {
      document.dispatchEvent(new KeyboardEvent('keyup', { key: 'Escape' }));
    });
    expect([onPress.mock.calls.length, onCancel.mock.calls.length]).toEqual([1, 3]);
  });

  it('an action that cannot run now takes no tap and has its reason under it', () => {
    show({ isWarning: true, reason: 'Нужна сеть' });
    tap('ask-action');
    expect(onPress).not.toHaveBeenCalled();
    expect(part('ask-action').getAttribute('aria-disabled')).toBe('true');
    expect(part('ask-action').getAttribute('aria-label')).toBe('Удалить. Нужна сеть');
    expect(part('ask').textContent).toMatch(/УдалитьНужна сеть$/);
  });
});
