import {
  type ImplementedKind,
  type InverseCommand,
  parseCommand,
  type ParseResult,
  withEnvelope,
} from '@tally/shared/commands';

import type { DispatchDeps, DispatchInput } from './dispatch-types';

/** The command of a gesture with a fresh envelope, checked by its payload's schema. */
export const buildCommand = <K extends ImplementedKind>(
  deps: Pick<DispatchDeps, 'clock' | 'newId' | 'deviceId'> & {
    /** The clientTs of a command made at `now`. */
    readonly clientTsAt: (now: string) => string;
  },
  input: DispatchInput<K>,
): ParseResult => {
  const now = deps.clock().toISOString();
  const payload =
    typeof input.payload === 'function' ? input.payload({ newId: deps.newId, now }) : input.payload;
  const envelope = {
    commandId: deps.newId(),
    clientTs: deps.clientTsAt(now),
    deviceId: deps.deviceId,
    source: input.source,
  };
  // kind + payload are re-validated by parseCommand; TypeScript cannot pair them through K.
  return parseCommand(withEnvelope({ kind: input.kind, payload } as InverseCommand, envelope));
};
