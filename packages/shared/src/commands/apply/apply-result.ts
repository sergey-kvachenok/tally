import type { Command, CommandOf } from '../command';
import type { ImplementedKind } from '../payloads';
import type { RefusalReason } from '../refusal';
import type { ReadModel } from './read-model';
import type { RowChange } from './row-change';

/** The injected clock; domain code never reads the system time itself. */
export type Clock = () => Date;

export type ApplySuccess = {
  readonly ok: true;
  readonly changes: readonly RowChange[];
  /** What undoes it. */
  readonly inverse?: Command;
};
export type ApplyRefusal = { readonly ok: false; readonly refusal: RefusalReason };
export type ApplyResult = ApplySuccess | ApplyRefusal;

/** A pure applier of one kind: same model + command → same result. */
export type Applier<K extends ImplementedKind> = (
  model: ReadModel,
  command: CommandOf<K>,
) => ApplyResult;
