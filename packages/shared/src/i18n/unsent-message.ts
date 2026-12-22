import type { MessageRef } from './format';
import { MESSAGE_KEY } from './keys';
import { CHANGES, WILL_BE_SENT } from './plural';

/** «Не отправлено: 3 изменения — отправятся, …»: the noun and the verb agree with `count`. */
export const unsentMessage = (count: number): MessageRef => ({
  key: MESSAGE_KEY.SyncNotSent,
  params: {
    count,
    changes: { count, word: CHANGES },
    willBeSent: { count, word: WILL_BE_SENT },
  },
});
