import type { MessageRef } from './format';
import { MESSAGE_KEY, type MessageKey } from './keys';
import { CHANGES, WILL_BE_SENT } from './plural';

// What is said about the changes that are not in the account (requirements 8 «Аккаунт»): those that
// wait, and those the server refused. The words agree with their number.

/** What the waiting changes wait for: requirements 8 names one reason at a time. */
export const WAIT_REASON = {
  Network: 'network',
  Session: 'session',
  Refusal: 'refusal',
} as const;
export type WaitReason = (typeof WAIT_REASON)[keyof typeof WAIT_REASON];

const WHEN: Readonly<Record<WaitReason, MessageKey>> = {
  [WAIT_REASON.Network]: MESSAGE_KEY.WhenNetwork,
  [WAIT_REASON.Session]: MESSAGE_KEY.WhenSignedIn,
  [WAIT_REASON.Refusal]: MESSAGE_KEY.WhenRefusalDecided,
};

const counted = (count: number) => ({ count, changes: { count, word: CHANGES } });

/** «Не отправлено: 3 изменения — отправятся, когда …»: the noun and the verb agree with `count`. */
export const unsentMessage = (count: number, reason: WaitReason): MessageRef => ({
  key: MESSAGE_KEY.SyncNotSent,
  params: {
    ...counted(count),
    willBeSent: { count, word: WILL_BE_SENT },
    when: { key: WHEN[reason] },
  },
});

/** The plaque's text: one change is «его», any other number «их», 21 included. */
export const refusedMessage = (count: number): MessageRef => ({
  key: count === 1 ? MESSAGE_KEY.RefusedOne : MESSAGE_KEY.RefusedMany,
  params: counted(count),
});

/** «Убрано: 1 изменение». */
export const discardedMessage = (count: number): MessageRef => ({
  key: MESSAGE_KEY.ToastDiscarded,
  params: counted(count),
});
