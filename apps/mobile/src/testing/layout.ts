import { act } from 'react';

// Tests only: jsdom lays nothing out, so a test says how large the elements it is about are, and
// `onLayout` tells the components. Installed before anything is mounted.

type Size = { readonly width: number; readonly height: number };

/** Of all calls of `layOut`: react-native-web keeps the first observer it makes. */
const observed: (() => void)[] = [];

/**
 * Gives every element with an `onLayout` the size `sizeOf` says, once it is on the page, and again at each
 * call of what it returns.
 */
export const layOut = (sizeOf: (element: HTMLElement) => Size): (() => void) => {
  class Observer {
    constructor(private readonly tell: (entries: readonly { target: Element }[]) => void) {}
    observe(target: Element): void {
      const tell = () => {
        this.tell([{ target }]);
      };
      observed.push(tell);
      tell();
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
  return () => {
    observed.forEach((tell) => {
      tell();
    });
  };
};

/** The measuring is answered in a later task. */
export const measured = async (): Promise<void> => {
  for (let task = 0; task < 2; task += 1) {
    await act(() => new Promise((done) => setTimeout(done, 0)));
  }
};
