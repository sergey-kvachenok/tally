import { MESSAGE_KEY } from '@tally/shared/i18n';
import { type ImplementedKind } from '@tally/shared/commands';

import type { DispatchInput, DispatchOptions } from './dispatch-types';
import { dispatchCommand } from './dispatcher-registry';
import { showRefused } from './show-message';

type Gesture = <K extends ImplementedKind>(
  input: DispatchInput<K>,
  options?: DispatchOptions,
) => boolean;

const applyGesture: Gesture = (input, options) => {
  const { ok } = dispatchCommand(input, options);
  if (!ok) showRefused({ key: MESSAGE_KEY.ToastGestureFailed });
  return ok;
};

/** One command of a tap: false when it could not be applied, which is said. Stable identity. */
export const useGesture = (): Gesture => applyGesture;
