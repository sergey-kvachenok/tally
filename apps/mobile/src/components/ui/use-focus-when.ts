import { type ComponentRef, type RefObject, useEffect, useState } from 'react';
import type { TextInput } from 'react-native';

/**
 * Focuses a field when `isAsked` turns true; true from the start is what this returns, for the field's
 * own `autoFocus`.
 */
export const useFocusWhen = (
  input: RefObject<ComponentRef<typeof TextInput> | null>,
  isAsked: boolean,
): boolean => {
  const [startsFocused] = useState(isAsked);
  useEffect(() => {
    if (isAsked && !startsFocused) input.current?.focus();
  }, [input, isAsked, startsFocused]);
  return startsFocused;
};
