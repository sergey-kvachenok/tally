import { MESSAGE_KEY, type MessageKey } from '@tally/shared/i18n';
import { EQUIPMENT, type Equipment, EXERCISE_TYPE, type ExerciseType } from '@tally/shared/model';

type TypeText = {
  /** When the library's short name of the type is not enough. */
  readonly name?: MessageKey;
  readonly example: MessageKey;
};
export const TYPE_TEXT: Readonly<Record<ExerciseType, TypeText>> = {
  [EXERCISE_TYPE.WeightReps]: {
    name: MESSAGE_KEY.TypeWeightRepsFull,
    example: MESSAGE_KEY.TypeWeightRepsExample,
  },
  [EXERCISE_TYPE.Bodyweight]: { example: MESSAGE_KEY.TypeBodyweightExample },
  [EXERCISE_TYPE.Time]: { example: MESSAGE_KEY.TypeTimeExample },
  [EXERCISE_TYPE.Cardio]: { example: MESSAGE_KEY.TypeCardioExample },
};

export const EQUIPMENTS: readonly Equipment[] = Object.values(EQUIPMENT);
export const EQUIPMENT_LABEL: Readonly<Record<Equipment, MessageKey>> = {
  [EQUIPMENT.Barbell]: MESSAGE_KEY.EquipmentBarbell,
  [EQUIPMENT.Dumbbell]: MESSAGE_KEY.EquipmentDumbbell,
  [EQUIPMENT.Machine]: MESSAGE_KEY.EquipmentMachine,
  [EQUIPMENT.Cable]: MESSAGE_KEY.EquipmentCable,
  [EQUIPMENT.Kettlebell]: MESSAGE_KEY.EquipmentKettlebell,
};

/** The folded rows of the form; one is open at a time. */
export type FormRow = 'weightStep' | 'equipment';

/** The example of «Таймер подхода»: the time of a set without one, and how long after 0 it is stopped. */
export const TIMER_EXAMPLE = { plannedSec: 120, overSec: 36 } as const;
