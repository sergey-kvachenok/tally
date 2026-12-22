import { MESSAGE_KEY, type MessageRef } from '@tally/shared/i18n';
import { REST_MIN_SEC, REST_NONE_SEC, REST_STEP_SEC, restSecondsSchema } from '@tally/shared/model';

import { formatMinutesSeconds, parseMinutesSeconds } from './minutes-seconds';

/** The rest one tap of − or + away: below the least rest there is only no rest. */
export const nextRest = (sec: number, direction: -1 | 1): number => {
  const next = sec + direction * REST_STEP_SEC;
  return next < REST_MIN_SEC ? REST_NONE_SEC : next;
};

type TypedRest =
  | { readonly ok: true; readonly sec: number }
  | { readonly ok: false; readonly message: MessageRef };

/** A typed rest, or why it is refused (requirements 4.6: 0:00 or at least 0:05, never empty). */
export const readRest = (text: string): TypedRest => {
  const typed = parseMinutesSeconds(text);
  if (typed !== null && restSecondsSchema.safeParse(typed).success) return { ok: true, sec: typed };
  const tooSmall = typed !== null && typed < REST_MIN_SEC;
  return {
    ok: false,
    message: tooSmall
      ? { key: MESSAGE_KEY.ToastTooSmall, params: { min: formatMinutesSeconds(REST_MIN_SEC) } }
      : { key: MESSAGE_KEY.ToastWrongTime },
  };
};
