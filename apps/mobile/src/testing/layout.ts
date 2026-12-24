import { act } from 'react';

// Tests only: jsdom lays nothing out, so a test says how large the elements it is about are, and
// `onLayout` tells the components. Installed before anything is mounted.

type Size = { readonly width: number; readonly height: number };

/** Gives every element with an `onLayout` the size `sizeOf` says, once it is on the page. */
export const layOut = (sizeOf: (element: HTMLElement) => Size): void => {
  class Observer {
    constructor(private readonly tell: (entries: readonly { target: Element }[]) => void) {}
    observe(target: Element): void {
      this.tell([{ target }]);
    }
    unobserve = (): void => undefined;
    disconnect = (): void => undefined;
  }
  Object.assign(window, { ResizeObserver: Observer });
  const give = (property: 'offsetWidth' | 'offsetHeight', side: keyof Size) => {
    Object.defineProperty(HTMLElement.prototype, property, {
      configurable: true,
      get(this: HTMLElement) {
        return sizeOf(this)[side];
      },
    });
  };
  give('offsetWidth', 'width');
  give('offsetHeight', 'height');
};

/** The measuring is answered in a later task. */
export const measured = async (): Promise<void> => {
  for (let task = 0; task < 2; task += 1) {
    await act(() => new Promise((done) => setTimeout(done, 0)));
  }
};
