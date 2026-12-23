import { type ComponentRef, useCallback, useEffect, useRef, useState } from 'react';
import { Keyboard, type TextInput } from 'react-native';

// A tap on a control leaves the field being typed in focused: React Native takes the focus away only
// for another field. What is typed there is taken before the control acts.

/** Takes what is typed; false when it is refused. */
type Take = () => boolean;

/** Of the one field that has the focus. */
let focused: Take | null = null;
/** Of the field whose text is not to be taken when it is left. */
let dropped: Take | null = null;

/** Ends the typing, before a gesture that depends on it; false when what was typed is refused. */
export const takeFocusedField = (): boolean => {
  const isTaken = focused?.() ?? true;
  Keyboard.dismiss();
  return isTaken;
};

/** Ends the typing for a gesture that gives up the form: what is typed is not taken, now or later. */
export const dropFocusedField = (): void => {
  dropped = focused;
  focused = null;
  Keyboard.dismiss();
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
    if (dropped === takeLatest) dropped = null;
    setFocused(true);
  }, [takeLatest]);
  const onBlur = useCallback(() => {
    release();
    setFocused(false);
    if (dropped === takeLatest) dropped = null;
    else takeLatest();
  }, [release, takeLatest]);
  return { input, isFocused, onFocus, onBlur };
};
