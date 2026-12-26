import type { Command, CommandOf } from '../command';
import type { ImplementedKind } from '../payloads';
import type { RefusalReason } from '../refusal';
import type { ReadModel } from './read-model';
import type { RowChange } from './row-change';

/** The injected clock; domain code never reads the system time itself. */
export type Clock = () => Date;

/** What went wrong before a command and it could settle by itself: applied, and reported by who applied it. */
export const APPLY_PROBLEM = {
  /** The clock was set back: the workout ends before it began. */
  EndBeforeStart: 'end_before_start',
} as const;
export type ApplyProblem = (typeof APPLY_PROBLEM)[keyof typeof APPLY_PROBLEM];

export type ApplySuccess = {
  readonly ok: true;
  readonly changes: readonly RowChange[];
  /** What undoes it. */
  readonly inverse?: Command;
  readonly problem?: ApplyProblem;
};
export type ApplyRefusal = { readonly ok: false; readonly refusal: RefusalReason };
export type ApplyResult = ApplySuccess | ApplyRefusal;
/** What a command is about, or why it is refused. */
export type Found<T> = ({ readonly ok: true } & T) | ApplyRefusal;

/** A pure applier of one kind: same model + command → same result. */
export type Applier<K extends ImplementedKind> = (
  model: ReadModel,
  command: CommandOf<K>,
) => ApplyResult;
