import { act } from 'react';
import { BackHandler } from 'react-native';
import { vi } from 'vitest';

type Handler = Parameters<typeof BackHandler.addEventListener>[1];

/**
 * Tests only: the system's back, which react-native-web has none of. Call it before the screen is mounted;
 * what it returns presses the back, and says whether the screen took it. vi.restoreAllMocks takes it off.
 */
export const watchSystemBack = (): (() => boolean) => {
  const handlers: Handler[] = [];
  vi.spyOn(BackHandler, 'addEventListener').mockImplementation((_event, handler) => {
    handlers.push(handler);
    return { remove: () => handlers.splice(handlers.indexOf(handler), 1) };
  });
  return () => {
    let isTaken = false;
    act(() => {
      isTaken = handlers.at(-1)?.(new Event('back')) ?? false;
    });
    return isTaken;
  };
};
