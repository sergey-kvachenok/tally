import { WEIGHT_UNIT, type WeightUnit } from '../model/constants';
import { EQUIPMENT, type Equipment } from '../model/exercise-constants';

// The weight steps of requirements 2.3 «Шаг веса»: the ones offered and the one an exercise has while
// the user chose none.

/** The steps offered in each unit, in the order of the chips. */
export const WEIGHT_STEPS: Readonly<Record<WeightUnit, readonly number[]>> = {
  [WEIGHT_UNIT.Kg]: [0.5, 1, 2, 2.5, 5],
  [WEIGHT_UNIT.Lb]: [1, 2.5, 5, 10],
};

type StepDefaults = {
  readonly byEquipment: Readonly<Partial<Record<Equipment, number>>>;
  /** Any other equipment, an own one and none. */
  readonly other: number;
};
const DEFAULT_STEPS: Readonly<Record<WeightUnit, StepDefaults>> = {
  [WEIGHT_UNIT.Kg]: {
    byEquipment: { [EQUIPMENT.Dumbbell]: 2, [EQUIPMENT.Machine]: 5 },
    other: 2.5,
  },
  [WEIGHT_UNIT.Lb]: { byEquipment: { [EQUIPMENT.Machine]: 10 }, other: 5 },
};

export const defaultWeightStep = (equipment: Equipment | null, unit: WeightUnit): number => {
  const { byEquipment, other } = DEFAULT_STEPS[unit];
  return (equipment === null ? undefined : byEquipment[equipment]) ?? other;
};
