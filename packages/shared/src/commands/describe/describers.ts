import { WEIGHT_UNIT } from '../../model/constants';
import { MESSAGE_KEY } from '../../i18n/keys';
import type { ImplementedKind } from '../payloads';
import { COMMAND_KIND } from '../vocabulary';
import { type Describer, say, sayAboutSet } from './description';

const M = MESSAGE_KEY;
const K = COMMAND_KIND;

const UNIT_KEY = { [WEIGHT_UNIT.Kg]: M.UnitKg, [WEIGHT_UNIT.Lb]: M.UnitLb } as const;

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
};
