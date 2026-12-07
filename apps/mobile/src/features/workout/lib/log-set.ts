import { lostSetFromRows, type PayloadOf, type COMMAND_KIND } from '@tally/shared/commands';
import type {
  WeightUnit,
  Workout,
  WorkoutDraft,
  WorkoutExercise,
  WorkoutSet,
} from '@tally/shared/model';

import type { SetValues } from './placeholders';
import { fromKg } from './weight-units';

// "✓" (requirements "Что делает «✓»"): the draft as it is, and where the draft is empty the
// placeholder becomes the fact. The unit typed is kept with the set; the rest before it runs
// from the previous "✓" of the workout.

type LogSetPayload = PayloadOf<typeof COMMAND_KIND.LogSet>;

export type LogSetSource = {
  readonly workout: Workout;
  readonly card: WorkoutExercise;
  readonly set: WorkoutSet;
  readonly draft: WorkoutDraft | null;
  readonly placeholder: SetValues | null;
  readonly unit: WeightUnit;
  /** doneAt of the latest done set of the workout, for the rest before this one. */
  readonly previousDoneAt: string | null;
  /** A timed set: the stopwatch's seconds replace the typed or placeholder seconds. */
  readonly seconds?: number;
};

const restSince = (previousDoneAt: string | null, now: string): number | null =>
  previousDoneAt === null
    ? null
    : Math.max(0, Math.round((Date.parse(now) - Date.parse(previousDoneAt)) / 1000));

/** The values "✓" records: typed first, then the placeholder. */
export const loggedValues = (
  draft: WorkoutDraft | null,
  placeholder: SetValues | null,
): SetValues => ({
  weightKg: draft?.weightKg ?? placeholder?.weightKg ?? null,
  reps: draft?.reps ?? placeholder?.reps ?? null,
  seconds: draft?.seconds ?? placeholder?.seconds ?? null,
});

/** The LogSet payload of the active row at `now`. */
export const logSetPayloadOf = (source: LogSetSource, now: string): LogSetPayload => {
  const { workout, card, set, draft, unit } = source;
  const values = loggedValues(draft, source.placeholder);
  const typedUnit = draft?.inputUnit ?? unit;
  const inputValue =
    draft?.inputValue ?? (values.weightKg === null ? null : fromKg(values.weightKg, typedUnit));
  return {
    setId: set.id,
    workoutExerciseId: card.id,
    weightKg: values.weightKg,
    reps: values.reps,
    seconds: source.seconds ?? values.seconds,
    distanceM: draft?.distanceM ?? null,
    rpe: draft?.rpe ?? set.rpe,
    inputUnit: typedUnit,
    inputValue,
    plannedRestSec: set.plannedRestSec ?? card.restSec ?? workout.defaultRestSec,
    actualRestSec: restSince(source.previousDoneAt, now),
    doneAt: now,
    restore: lostSetFromRows(workout, card, set),
  };
};

/** The latest doneAt among the workout's sets. */
export const lastDoneAt = (
  setsByCard: Readonly<Record<string, readonly WorkoutSet[]>>,
): string | null =>
  Object.values(setsByCard)
    .flat()
    .reduce<string | null>(
      (latest, set) =>
        set.doneAt !== null && (latest === null || set.doneAt > latest) ? set.doneAt : latest,
      null,
    );
