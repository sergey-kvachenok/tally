import { useCallback, useEffect, useRef, useState } from 'react';

import { useOnLeave } from '@/lib/navigation/use-on-leave';

export const STEP = { Down: -1, Up: 1 } as const;
export type StepDirection = (typeof STEP)[keyof typeof STEP];

export type StepperRules = {
  readonly value: number;
  readonly format: (value: number) => string;
  /** The number of a typed text, or null when it is refused (the caller says why). */
  readonly parse: (text: string) => number | null;
  /** The number one step from `value`. */
  readonly next: (value: number, direction: StepDirection) => number;
  /** A finished gesture changed the number: a tap, a whole hold, or a typed text. */
  readonly onCommit: (value: number) => void;
};

/**
 * What a stepper shows between its commits. Steps and typed characters stay here; the number
 * leaves once per gesture: on release, on blur, or when the user leaves before either.
 */
export const useStepperValue = (rules: StepperRules) => {
  // The gesture in progress: what is typed, or the number the held button has reached.
  const typed = useRef<string | null>(null);
  const held = useRef<number | null>(null);
  const [shown, setShown] = useState<string | null>(null);
  const latest = useRef(rules);
  // The number after the last commit, before the new `value` arrives with a render.
  const committed = useRef(rules.value);
  useEffect(() => {
    latest.current = rules;
    committed.current = rules.value;
  });
  const show = useCallback((text: string | null) => {
    setShown(text);
  }, []);
  /** The typed text as a number, once; a refused one leaves the number as it was. */
  const takeTyped = useCallback((): number => {
    const text = typed.current;
    typed.current = null;
    const { format, parse } = latest.current;
    const unchanged = text === null || text.trim() === format(committed.current);
    return unchanged ? committed.current : (parse(text.trim()) ?? committed.current);
  }, []);
  const commit = useCallback((value: number) => {
    if (value === committed.current) return;
    committed.current = value;
    latest.current.onCommit(value);
  }, []);
  const finish = useCallback(() => {
    const value = held.current ?? takeTyped();
    held.current = null;
    commit(value);
  }, [commit, takeTyped]);
  const type = useCallback(
    (text: string) => {
      typed.current = text;
      show(text);
    },
    [show],
  );
  const step = useCallback(
    (direction: StepDirection) => {
      const { next, format } = latest.current;
      held.current = next(held.current ?? takeTyped(), direction);
      show(format(held.current));
    },
    [show, takeTyped],
  );
  const settle = useCallback(() => {
    finish();
    show(null);
  }, [finish, show]);
  useOnLeave(settle);
  /** The field was left; a held button goes on, and its release ends the gesture. */
  const finishTyping = useCallback(() => {
    if (held.current === null) settle();
  }, [settle]);
  return { text: shown ?? rules.format(rules.value), type, step, finishTyping, settle };
};
