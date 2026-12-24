import { act } from 'react';

// Tests only: what a user does on a mounted screen, by the testIDs of its parts.

type Touch = 'touchstart' | 'touchmove' | 'touchend' | 'touchcancel';
type Finger = { readonly x: number; readonly y: number };

/** The elements whose testID begins with `prefix`. */
export const withPrefix = (prefix: string): string => `[data-testid^="${prefix}"]`;
/** What TalkBack says of an element; null: it has no label of its own. */
export const labelOf = (element: Element): string | null => element.getAttribute('aria-label');

/** The view a SortableList puts at its place around the element it drags. */
export const cellAround = (element: HTMLElement): HTMLElement => {
  const cell = element.parentElement?.parentElement?.parentElement;
  if (!cell) throw new Error('not an element of a sortable list');
  return cell;
};

/** The gestures on the screen that is mounted at the time of each. */
export const gesturesOn = (container: () => HTMLElement) => {
  const find = (id: string) => container().querySelector<HTMLElement>(`[data-testid="${id}"]`);
  const byTestId = (id: string): HTMLElement => {
    const element = find(id);
    if (element === null) throw new Error(`no ${id}`);
    return element;
  };
  /** What stands on the screen under a testID of `prefix`, in order. */
  const all = (prefix: string) => [
    ...container().querySelectorAll<HTMLElement>(withPrefix(prefix)),
  ];
  /** The labels of the same. */
  const labels = (prefix: string) => all(prefix).map(labelOf);
  /** The lines of an open menu. */
  const menuLines = (id: string) =>
    [...byTestId(id).querySelectorAll('[role="menuitem"]')].map(({ textContent }) => textContent);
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
  /** A finger goes down on it, at this point of the page, and moves by what each step says. */
  const drag = (id: string, from: Finger = { x: 500, y: 500 }) => {
    let finger = from;
    const second: Finger = { x: 400, y: 400 };
    touchEvent(id, 'touchstart', finger, [finger]);
    return {
      by: (x: number, y: number) => {
        finger = { x: finger.x + x, y: finger.y + y };
        touchEvent(id, 'touchmove', finger, [finger]);
      },
      /** The finger goes up, `x` and `y` further than its last move said. */
      up: (x = 0, y = 0) => {
        touchEvent(id, 'touchend', { x: finger.x + x, y: finger.y + y }, []);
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
  return { find, byTestId, all, labels, menuLines, tap, tapTwice, touch, drag, typeIn, enter };
};
