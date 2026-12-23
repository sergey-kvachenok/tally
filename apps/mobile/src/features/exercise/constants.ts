import { MESSAGE_KEY, type MessageKey } from '@tally/shared/i18n';
import {
  EQUIPMENT,
  type Equipment,
  EXERCISE_TYPE,
  type OwnExerciseType,
  ownExerciseTypeSchema,
} from '@tally/shared/model';

/** The types the form offers, in the order of requirements 4.6. */
export const OWN_TYPES: readonly OwnExerciseType[] = ownExerciseTypeSchema.options;

type TypeText = {
  /** When the library's short name of the type is not enough. */
  readonly name?: MessageKey;
  readonly example: MessageKey;
};
export const TYPE_TEXT: Readonly<Record<OwnExerciseType, TypeText>> = {
  [EXERCISE_TYPE.WeightReps]: {
    name: MESSAGE_KEY.TypeWeightRepsFull,
    example: MESSAGE_KEY.TypeWeightRepsExample,
  },
  [EXERCISE_TYPE.Bodyweight]: { example: MESSAGE_KEY.TypeBodyweightExample },
  [EXERCISE_TYPE.Time]: { example: MESSAGE_KEY.TypeTimeExample },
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
