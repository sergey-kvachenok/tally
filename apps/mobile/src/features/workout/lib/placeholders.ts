import { SET_STATUS, SET_TYPE, type WorkoutSet } from '@tally/shared/model';

// Placeholders "как в прошлый раз" (requirements "Строка подхода", "Откуда берётся история";
// the full progression is S5). A row shows, in this order: the fact just done before it in this
// card (after 100 × 8 the next row offers 100 × 8), the same set of last time (by number among
// sets of its kind; a set last time lacked takes the last one), the plan, else nothing.

export type SetValues = {
  readonly weightKg: number | null;
  readonly reps: number | null;
  readonly seconds: number | null;
};

const isWarmup = (set: WorkoutSet): boolean => set.setType === SET_TYPE.Warmup;
const sameKind = (a: WorkoutSet, b: WorkoutSet): boolean => isWarmup(a) === isWarmup(b);

const valuesOf = (set: WorkoutSet): SetValues => ({
  weightKg: set.weightKg,
  reps: set.reps,
  seconds: set.seconds,
});

const planOf = (set: WorkoutSet): SetValues | null =>
  set.plannedWeightKg === null && set.plannedReps === null && set.plannedSeconds === null
    ? null
    : { weightKg: set.plannedWeightKg, reps: set.plannedReps, seconds: set.plannedSeconds };

/** The last done set of the same kind before this one in its card. */
const doneBefore = (set: WorkoutSet, cardSets: readonly WorkoutSet[]): WorkoutSet | undefined =>
  cardSets
    .filter((s) => s.status === SET_STATUS.Done && s.setNo < set.setNo && sameKind(s, set))
    .at(-1);

/** Last time's set with the same number among sets of its kind, else last time's last one. */
const lastTime = (
  set: WorkoutSet,
  cardSets: readonly WorkoutSet[],
  previous: readonly WorkoutSet[],
): WorkoutSet | undefined => {
  const ordinal = cardSets.filter((s) => sameKind(s, set) && s.setNo < set.setNo).length;
  const candidates = previous.filter((s) => sameKind(s, set));
  return candidates[ordinal] ?? candidates.at(-1);
};

/** What a row offers before anything is typed; null = an empty row. */
export const placeholderOf = (
  set: WorkoutSet,
  cardSets: readonly WorkoutSet[],
  previous: readonly WorkoutSet[],
): SetValues | null => {
  const source = isWarmup(set)
    ? undefined
    : (doneBefore(set, cardSets) ?? lastTime(set, cardSets, previous));
  if (source !== undefined) return valuesOf(source);
  const warmupLastTime = isWarmup(set) ? lastTime(set, cardSets, previous) : undefined;
  return planOf(set) ?? (warmupLastTime === undefined ? null : valuesOf(warmupLastTime));
};
