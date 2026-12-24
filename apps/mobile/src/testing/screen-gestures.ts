import { act } from 'react';

// Tests only: what a user does on a mounted screen, by the testIDs of its parts.

type Touch = 'touchstart' | 'touchend';

/** The gestures on the screen that is mounted at the time of each. */
export const gesturesOn = (container: () => HTMLElement) => {
  const find = (id: string) => container().querySelector<HTMLElement>(`[data-testid="${id}"]`);
  const byTestId = (id: string): HTMLElement => {
    const element = find(id);
    if (element === null) throw new Error(`no ${id}`);
    return element;
  };
  const send = (id: string, event: Event) => {
    act(() => {
      byTestId(id).dispatchEvent(event);
    });
  };
  /** A tap takes the focus from no field, as on the phone. */
  const tap = (id: string) => {
    send(id, new MouseEvent('click', { bubbles: true }));
  };
  /** Two fast taps: the second comes before anything is drawn again. */
  const tapTwice = (id: string) => {
    const element = byTestId(id);
    act(() => {
      element.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      element.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
  };
  const touch = (id: string, type: Touch) => {
    const point = { identifier: 1, target: byTestId(id), pageX: 1, pageY: 1, force: 1 };
    const touches = type === 'touchstart' ? [point] : [];
    const event = new window.Event(type, { bubbles: true, cancelable: true });
    send(id, Object.assign(event, { touches, targetTouches: touches, changedTouches: [point] }));
  };
  /** Types into a field and stays in it. */
  const typeIn = (id: string, text: string) => {
    const field = byTestId(id);
    const { prototype } = field.tagName === 'TEXTAREA' ? HTMLTextAreaElement : HTMLInputElement;
    act(() => {
      field.focus();
      Object.getOwnPropertyDescriptor(prototype, 'value')?.set?.call(field, text);
      field.dispatchEvent(new window.Event('input', { bubbles: true }));
    });
  };
  /** Types into a field and leaves it. */
  const enter = (id: string, text: string) => {
    typeIn(id, text);
    act(() => {
      byTestId(id).blur();
    });
  };
  return { find, byTestId, tap, tapTwice, touch, typeIn, enter };
};
