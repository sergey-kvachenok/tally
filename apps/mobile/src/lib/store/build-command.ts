import { type ImplementedKind, parseCommand, type ParseResult } from '@tally/shared/commands';

import type { DispatchDeps, DispatchInput } from './dispatch-types';

/** The command of a gesture, checked by its payload's schema. */
export const buildCommand = <K extends ImplementedKind>(
  { clock, newId }: Pick<DispatchDeps, 'clock' | 'newId'>,
  { kind, payload }: DispatchInput<K>,
): ParseResult =>
  parseCommand({
    kind,
    payload:
      typeof payload === 'function' ? payload({ newId, now: clock().toISOString() }) : payload,
  });
