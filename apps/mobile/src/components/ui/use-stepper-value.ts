import { useCallback, useEffect, useRef, useState } from 'react';

import { useOnLeave } from '@/lib/navigation/use-on-leave';
import type { StepDirection } from '@/lib/number-entry/step-direction';

import { isTypingDropped } from './focused-field';

export type StepperRules = {
  /** Null is an empty value. */
  readonly value: number | null;
  readonly format: (value: number) => string;
  /** The number of a typed text (null for an empty one), or null when it is refused (the caller says why). */
  readonly parse: (text: string) => { readonly value: number | null } | null;
  /** The number one step from `value`. */
  readonly next: (value: number | null, direction: StepDirection) => number | null;
  /**
   * A finished gesture changed the number: a tap, a whole hold, or a typed text. False: the change was
   * not made, and the number is the one before.
   */
  readonly onCommit: (value: number | null) => boolean;
  /** The text being typed, before it is taken; null: the typing ended. */
  readonly onTyping?: ((text: string | null) => void) | undefined;
};

/** A number the gesture has come to; null in its place: there is none, or it was refused. */
type Reached = { readonly value: number | null };

const textOf = ({ format }: StepperRules, value: number | null): string =>
  value === null ? '' : format(value);

/**
 * What a stepper shows between its commits. Steps and typed characters stay here; the number
 * leaves once per gesture: on release, on blur, or when the user leaves before either.
 */
export const useStepperValue = (rules: StepperRules) => {
  // The gesture in progress: what is typed, or the number the held button has reached.
  const typed = useRef<string | null>(null);
  const held = useRef<Reached | null>(null);
  const [shown, setShown] = useState<string | null>(null);
  const latest = useRef(rules);
  // The number after the last commit, before the new `value` arrives with a render.
  const committed = useRef(rules.value);
  useEffect(() => {
    latest.current = rules;
    committed.current = rules.value;
  });
  /** The number of the typed text, once; the one there is when nothing new is typed; null: refused. */
  const takeTyped = useCallback((): Reached | null => {
    const text = typed.current;
    typed.current = null;
    if (text !== null) latest.current.onTyping?.(null);
    const isSame = text === null || text.trim() === textOf(latest.current, committed.current);
    return isSame ? { value: committed.current } : latest.current.parse(text.trim());
  }, []);
  /** False when the change was not made. */
  const commit = useCallback((value: number | null): boolean => {
    const before = committed.current;
    if (value === before) return true;
    committed.current = value;
    const isMade = latest.current.onCommit(value);
    if (!isMade) committed.current = before;
    return isMade;
  }, []);
  /** Ends the gesture; false when the typed text or the change is refused: the number is as it was. */
  const settle = useCallback((): boolean => {
    const reached = held.current ?? takeTyped();
    held.current = null;
    const isTaken = reached !== null && commit(reached.value);
    setShown(null);
    return isTaken;
  }, [commit, takeTyped]);
  const type = useCallback((text: string) => {
    typed.current = text;
    setShown(text);
    latest.current.onTyping?.(text.trim());
  }, []);
  const step = useCallback(
    (direction: StepDirection) => {
      const { value } = held.current ?? takeTyped() ?? { value: committed.current };
      held.current = { value: latest.current.next(value, direction) };
      setShown(textOf(latest.current, held.current.value));
    },
    [takeTyped],
  );
  useOnLeave(() => {
    if (!isTypingDropped()) settle();
  });
  /** The field was left; a held button goes on, and its release ends the gesture. */
  const finishTyping = useCallback(
    (): boolean => (held.current === null ? settle() : true),
    [settle],
  );
  return { text: shown ?? textOf(rules, rules.value), type, step, finishTyping, settle };
};
