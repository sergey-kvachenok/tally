import { type ImplementedKind, parseCommand, type ParseResult } from '@tally/shared/commands';
import { localDayOf } from '@tally/shared/workout';

import type { DispatchDeps, DispatchInput } from './dispatch-types';

/** The command of a gesture, checked by its payload's schema. */
export const buildCommand = <K extends ImplementedKind>(
  { clock, zone, newId }: Pick<DispatchDeps, 'clock' | 'zone' | 'newId'>,
  { kind, payload }: DispatchInput<K>,
): ParseResult => {
  if (typeof payload !== 'function') return parseCommand({ kind, payload });
  const at = clock();
  const now = at.toISOString();
  // The day asks the phone for its zone, which is slow: only a payload that takes it does.
  const today = () => localDayOf(at, zone);
  return parseCommand({ kind, payload: payload({ newId, now, today }) });
};
