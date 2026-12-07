import {
  SET_STATUS,
  SET_TYPE,
  SET_TYPE_SOURCE,
  type SetType,
  type WorkoutSet,
} from '@tally/shared/model';

import { WARMUP_WEIGHT_RATIO } from '../constants';

// Automatic warm-up (requirements "Разминка"): a done set is a warm-up when it stands before
// the heaviest done set of the card, weighs under 80 % of it and has fewer reps. Recomputed after
// every set; a manual or template type is never touched.

export type TypeChange = { readonly setId: string; readonly setType: SetType };

type Weighed = WorkoutSet & { readonly weightKg: number; readonly reps: number };

const isWeighedDone = (set: WorkoutSet): set is Weighed =>
  set.status === SET_STATUS.Done && set.weightKg !== null && set.reps !== null;

const heaviestOf = (sets: readonly Weighed[]): Weighed | undefined =>
  sets.reduce<Weighed | undefined>(
    (best, set) => (best === undefined || set.weightKg > best.weightKg ? set : best),
    undefined,
  );

const isWarmupBy = (set: WorkoutSet, heaviest: Weighed | undefined): boolean =>
  heaviest !== undefined &&
  isWeighedDone(set) &&
  set.setNo < heaviest.setNo &&
  set.weightKg < WARMUP_WEIGHT_RATIO * heaviest.weightKg &&
  set.reps < heaviest.reps;

/** The automatic type changes a card's sets need now (empty = all agree). */
export const autoTypeChanges = (sets: readonly WorkoutSet[]): readonly TypeChange[] => {
  const heaviest = heaviestOf(sets.filter(isWeighedDone));
  return sets
    .filter((set) => set.typeSource === SET_TYPE_SOURCE.Auto && set.setType !== SET_TYPE.Drop)
    .map((set) => ({
      setId: set.id,
      setType: isWarmupBy(set, heaviest) ? SET_TYPE.Warmup : SET_TYPE.Work,
      current: set.setType,
    }))
    .filter((change) => change.setType !== change.current)
    .map(({ setId, setType }) => ({ setId, setType }));
};
