import { COMMAND_KIND } from '../vocabulary';
import { logUiEventPayloadSchema } from './log-ui-event';
import { updateSettingsPayloadSchema } from './update-settings';

// Payload schema per implemented kind. A kind joins the typed union by one row here, one
// applier in APPLIERS and one describer in DESCRIBERS; the type system refuses a missing one.

export const COMMAND_PAYLOADS = {
  [COMMAND_KIND.LogUiEvent]: logUiEventPayloadSchema,
  [COMMAND_KIND.UpdateSettings]: updateSettingsPayloadSchema,
} as const;

export type ImplementedKind = keyof typeof COMMAND_PAYLOADS;
export const IMPLEMENTED_KINDS = Object.keys(COMMAND_PAYLOADS) as readonly ImplementedKind[];

export const isImplementedKind = (kind: string): kind is ImplementedKind =>
  Object.hasOwn(COMMAND_PAYLOADS, kind);
