import type { MessageRef } from '../../i18n/format';
import type { MessageKey } from '../../i18n/keys';
import type { ReadModel } from '../apply/read-model';
import type { CommandOf } from '../command';
import type { ImplementedKind } from '../payloads';
import type { RefusalReason } from '../refusal';

/** The toast text of a command as an i18n message, or why it cannot be described. */
export type Description =
  | { readonly ok: true; readonly message: MessageRef }
  | { readonly ok: false; readonly refusal: RefusalReason };

export type Describer<K extends ImplementedKind> = (
  command: CommandOf<K>,
  model: ReadModel,
) => Description;

export const say = (key: MessageKey, params?: MessageRef['params']): Description => ({
  ok: true,
  message: params === undefined ? { key } : { key, params },
});
