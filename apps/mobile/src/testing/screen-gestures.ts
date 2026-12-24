import { act } from 'react';

// Tests only: what a user does on a mounted screen, by the testIDs of its parts.

type Touch = 'touchstart' | 'touchmove' | 'touchend' | 'touchcancel';
type Finger = { readonly x: number; readonly y: number };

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
  /** An event of the finger `changed`; `down` are all that are on the screen after it. */
  const touchEvent = (id: string, type: Touch, changed: Finger, down: readonly Finger[]) => {
    const event = new window.Event(type, { bubbles: true, cancelable: true });
    const pointOf = ({ x, y }: Finger, identifier: number) => ({
      identifier,
      target: byTestId(id),
      pageX: x,
      pageY: y,
      force: 1,
    });
    const touches = down.map(pointOf);
    const at = down.indexOf(changed);
    const changedTouches = [pointOf(changed, Math.max(0, at))];
    send(id, Object.assign(event, { touches, targetTouches: touches, changedTouches }));
  };
  const touch = (id: string, type: 'touchstart' | 'touchend') => {
    const finger = { x: 1, y: 1 };
    touchEvent(id, type, finger, type === 'touchstart' ? [finger] : []);
  };
  /** A finger goes down on it in the middle of the page and moves by what each step says. */
  const drag = (id: string) => {
    let finger: Finger = { x: 500, y: 500 };
    const second: Finger = { x: 400, y: 400 };
    touchEvent(id, 'touchstart', finger, [finger]);
    return {
      by: (x: number, y: number) => {
        finger = { x: finger.x + x, y: finger.y + y };
        touchEvent(id, 'touchmove', finger, [finger]);
      },
      up: () => {
        touchEvent(id, 'touchend', finger, []);
      },
      /** The system took the touch away. */
      cancel: () => {
        touchEvent(id, 'touchcancel', finger, []);
      },
      /** A second finger goes down, and up again. */
      secondFinger: () => {
        touchEvent(id, 'touchstart', second, [finger, second]);
        touchEvent(id, 'touchend', second, [finger]);
      },
    };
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
  return { find, byTestId, tap, tapTwice, touch, drag, typeIn, enter };
};
