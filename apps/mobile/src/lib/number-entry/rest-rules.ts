import { REST_MIN_SEC, REST_NONE_SEC, REST_STEP_SEC, restSecondsSchema } from '@tally/shared/model';

import { NUMBER_KIND } from './number-kind';
import type { NumberRules } from './number-rules';

/** A rest: none, or at least the least one (requirements 4.6 «Отдых»). */
export const REST_RULES: NumberRules = {
  kind: NUMBER_KIND.Time,
  step: REST_STEP_SEC,
  least: REST_MIN_SEC,
  none: REST_NONE_SEC,
  schema: restSecondsSchema,
};
