import { useEffect, useState, useSyncExternalStore } from 'react';
import { AppState, Platform } from 'react-native';

// Which window Android gives the keyboard to. Modal says onShow when its window is shown, which is before
// the window has the input focus, and a keyboard asked for in between is not shown. No event tells of the
// focus of a window of Modal; the one of the app's own window losing it does (AppState, Android only).

const ANDROID = 'android';
const hasEvents = (): boolean => Platform.OS === ANDROID;

let isAppInFront = true;
const listeners = new Set<() => void>();
const note = (isInFront: boolean) => () => {
  isAppInFront = isInFront;
  for (const listener of listeners) listener();
};
if (hasEvents()) {
  AppState.addEventListener('focus', note(true));
  AppState.addEventListener('blur', note(false));
}
const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
const isInFront = (): boolean => isAppInFront;

type WindowTurn = {
  /**
   * False while another window is still over the app: the focus would go from one to the other, and
   * nothing would tell of it.
   */
  readonly isVisible: boolean;
  /** For Modal's onShow, where it is the answer. */
  readonly onShow: (() => void) | undefined;
};

/** When a window with a field may be shown, and `onShown` once its field may ask for the keyboard. */
export const useWindowTurn = (hasField: boolean, onShown: (() => void) | undefined): WindowTurn => {
  const isWaiting = hasField && hasEvents();
  const isFront = useSyncExternalStore(subscribe, isInFront);
  const [isTurn, setTurn] = useState(isFront);
  if (isFront && !isTurn) setTurn(true);
  const hasFocus = isWaiting && isTurn && !isFront;
  useEffect(() => {
    if (hasFocus) onShown?.();
  }, [hasFocus, onShown]);
  return isWaiting
    ? { isVisible: isTurn, onShow: undefined }
    : { isVisible: true, onShow: onShown };
};
