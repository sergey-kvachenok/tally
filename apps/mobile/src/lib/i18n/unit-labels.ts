import { MESSAGE_KEY, type MessageKey } from '@tally/shared/i18n';
import {
  DISTANCE_UNIT,
  type DistanceUnit,
  WEIGHT_UNIT,
  type WeightUnit,
} from '@tally/shared/model';

export const WEIGHT_UNIT_LABEL: Readonly<Record<WeightUnit, MessageKey>> = {
  [WEIGHT_UNIT.Kg]: MESSAGE_KEY.UnitKg,
  [WEIGHT_UNIT.Lb]: MESSAGE_KEY.UnitLb,
};
export const DISTANCE_UNIT_LABEL: Readonly<Record<DistanceUnit, MessageKey>> = {
  [DISTANCE_UNIT.Km]: MESSAGE_KEY.UnitKm,
  [DISTANCE_UNIT.Mi]: MESSAGE_KEY.UnitMi,
};

// In the order they are offered.
export const WEIGHT_UNITS: readonly WeightUnit[] = Object.values(WEIGHT_UNIT);
export const DISTANCE_UNITS: readonly DistanceUnit[] = Object.values(DISTANCE_UNIT);
