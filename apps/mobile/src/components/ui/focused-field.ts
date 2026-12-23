import { type ComponentRef, useCallback, useEffect, useRef, useState } from 'react';
import { Keyboard, type TextInput } from 'react-native';

// A tap on a control leaves the field being typed in focused: React Native takes the focus away only
// for another field. What is typed there is taken before the control acts.

/** Takes what is typed; false when it is refused. */
type Take = () => boolean;

/** Of the one field that has the focus. */
let focused: Take | null = null;

/** Ends the typing, before a gesture that depends on it; false when what was typed is refused. */
export const takeFocusedField = (): boolean => {
  const isTaken = focused?.() ?? true;
  Keyboard.dismiss();
  return isTaken;
};

/**
 * A field whose text is taken when it is left: by Enter, by another field, by a control that asks for
 * it (takeFocusedField), by the keyboard going away. `take` may be called more than once.
 */
export const useFocusedField = (take: Take) => {
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const [isFocused, setFocused] = useState(false);
  const latest = useRef(take);
  useEffect(() => {
    latest.current = take;
  });
  const [takeLatest] = useState<Take>(() => () => latest.current());
  const release = useCallback(() => {
    if (focused === takeLatest) focused = null;
  }, [takeLatest]);
  useEffect(() => release, [release]);
  // Android hides the keyboard on Back and keeps the focus: the typed text is taken then too.
  useEffect(() => {
    if (!isFocused) return undefined;
    const hidden = Keyboard.addListener('keyboardDidHide', () => input.current?.blur());
    return () => {
      hidden.remove();
    };
  }, [isFocused]);
  const onFocus = useCallback(() => {
    focused = takeLatest;
    setFocused(true);
  }, [takeLatest]);
  const onBlur = useCallback(() => {
    release();
    setFocused(false);
    takeLatest();
  }, [release, takeLatest]);
  return { input, isFocused, onFocus, onBlur };
};
