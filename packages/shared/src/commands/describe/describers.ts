import { WEIGHT_UNIT } from '../../model/constants';
import { REORDER_SOURCE, SET_TYPE } from '../../model/workout-constants';
import { MESSAGE_KEY, type MessageKey } from '../../i18n/keys';
import type { ReadModel } from '../apply/read-model';
import type { ImplementedKind } from '../payloads';
import { COMMAND_KIND } from '../vocabulary';
import { type Describer, type Description, say, sayAboutSet } from './description';
import { exerciseNameOf, liftedCardOf } from './exercise-name';

const M = MESSAGE_KEY;
const K = COMMAND_KIND;

const UNIT_KEY = { [WEIGHT_UNIT.Kg]: M.UnitKg, [WEIGHT_UNIT.Lb]: M.UnitLb } as const;
const SET_TYPE_KEY = {
  [SET_TYPE.Work]: M.SetTypeWork,
  [SET_TYPE.Warmup]: M.SetTypeWarmup,
  [SET_TYPE.Drop]: M.SetTypeDrop,
} as const;

/** A toast that names the set by its number and nothing else. */
const aboutSet = (model: ReadModel, setId: string, key: MessageKey): Description =>
  sayAboutSet(model, setId, (setNo) => say(key, { setNo }));

/** "Set 3 logged: 100 kg × 10" in the unit the user typed; without weight or reps, shorter. */
const describeLogSet: Describer<typeof K.LogSet> = ({ payload: p }, model) =>
  sayAboutSet(model, p.setId, (setNo) => {
    const weight = p.inputValue ?? p.weightKg;
    if (weight === null || p.reps === null) return say(M.ToastLogSet, { setNo });
    const unit = p.inputValue === null ? WEIGHT_UNIT.Kg : p.inputUnit;
    return say(M.ToastLogSetWeightReps, {
      setNo,
      weight,
      unit: { key: UNIT_KEY[unit] },
      reps: p.reps,
    });
  });

/** "<Exercise> moved up": the card the first "✓" lifted, by name when it has one. */
const describeAutoReorder = (
  model: ReadModel,
  workoutId: string,
  order: readonly string[],
): Description => {
  const lifted = liftedCardOf(model, workoutId, order);
  const card = lifted === null ? null : model.getWorkoutExercise(lifted);
  const exercise = card === null ? null : exerciseNameOf(model, card.exerciseId);
  return exercise === null
    ? say(M.ToastReorderExerciseAuto)
    : say(M.ToastReorderExerciseAutoNamed, { exercise });
};

/** describeCommand row per implemented kind; the mapped type refuses a missing one. */
export const DESCRIBERS: { readonly [Kind in ImplementedKind]: Describer<Kind> } = {
  [K.StartWorkout]: () => say(M.ToastStartWorkout),
  [K.DiscardWorkout]: () => say(M.ToastDiscardWorkout),
  [K.ClaimWorkout]: ({ deviceId, payload }) =>
    say(payload.activeDeviceId === deviceId ? M.ToastClaimWorkoutHere : M.ToastClaimWorkoutAway),
  [K.FinishWorkout]: () => say(M.ToastFinishWorkout),
  [K.ReopenWorkout]: () => say(M.ToastReopenWorkout),
  [K.LogSet]: describeLogSet,
  [K.UnlogSet]: ({ payload }, model) =>
    sayAboutSet(model, payload.setId, (setNo) => say(M.ToastUnlogSet, { setNo })),
  [K.EditSet]: ({ payload }, model) =>
    sayAboutSet(model, payload.setId, (setNo) => say(M.ToastEditSet, { setNo })),
  [K.StartSet]: ({ payload }, model) =>
    sayAboutSet(model, payload.setId, (setNo) =>
      say(payload.startedAt === null ? M.ToastStartSetCleared : M.ToastStartSet, { setNo }),
    ),
  [K.AddSet]: ({ payload }) => say(M.ToastAddSet, { setNo: payload.setNo }),
  [K.DeleteSet]: ({ payload }, model) =>
    sayAboutSet(model, payload.setId, (setNo) => say(M.ToastDeleteSet, { setNo })),
  [K.RestoreSet]: ({ payload }) => say(M.ToastRestoreSet, { setNo: payload.set.setNo }),
  [K.LogUiEvent]: () => say(M.ToastLogUiEvent),
  [K.UpdateSettings]: () => say(M.ToastUpdateSettings),
  [K.EditWorkout]: () => say(M.ToastEditWorkout),
  [K.SetSetType]: ({ payload }, model) =>
    sayAboutSet(model, payload.setId, (setNo) =>
      say(M.ToastSetSetType, { setNo, type: { key: SET_TYPE_KEY[payload.setType] } }),
    ),
  [K.SetRpe]: ({ payload: { setId, rpe } }, model) =>
    sayAboutSet(model, setId, (setNo) =>
      rpe === null ? say(M.ToastSetRpeCleared, { setNo }) : say(M.ToastSetRpe, { setNo, rpe }),
    ),
  [K.MarkSetsNotDone]: () => say(M.ToastMarkSetsNotDone),
  [K.MarkSetsPending]: () => say(M.ToastMarkSetsPending),
  [K.AddExercise]: () => say(M.ToastAddExercise),
  [K.RemoveExercise]: () => say(M.ToastRemoveExercise),
  [K.ReplaceExercise]: () => say(M.ToastReplaceExercise),
  [K.SkipExercise]: () => say(M.ToastSkipExercise),
  [K.UnskipExercise]: () => say(M.ToastUnskipExercise),
  [K.ReorderExercise]: ({ payload }, model) =>
    payload.source === REORDER_SOURCE.Auto
      ? describeAutoReorder(model, payload.workoutId, payload.order)
      : say(M.ToastReorderExercise),
  [K.AddNote]: () => say(M.ToastAddNote),
  [K.EditNote]: () => say(M.ToastEditNote),
  [K.DeleteNote]: () => say(M.ToastDeleteNote),
  [K.UpsertExercise]: () => say(M.ToastUpsertExercise),
  [K.SetDraft]: ({ payload }, model) => aboutSet(model, payload.setId, M.ToastSetDraft),
  [K.ActivateRow]: ({ payload }, model) => aboutSet(model, payload.setId, M.ToastActivateRow),
};
