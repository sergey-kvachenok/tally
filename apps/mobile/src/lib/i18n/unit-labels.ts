import { MESSAGE_KEY, type MessageKey } from '@tally/shared/i18n';
import { WEIGHT_UNIT, type WeightUnit } from '@tally/shared/model';

export const WEIGHT_UNIT_LABEL: Readonly<Record<WeightUnit, MessageKey>> = {
  [WEIGHT_UNIT.Kg]: MESSAGE_KEY.UnitKg,
  [WEIGHT_UNIT.Lb]: MESSAGE_KEY.UnitLb,
};

/** In the order they are offered. */
export const WEIGHT_UNITS: readonly WeightUnit[] = Object.values(WEIGHT_UNIT);
