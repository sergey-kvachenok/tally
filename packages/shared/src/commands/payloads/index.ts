import { COMMAND_KIND } from '../vocabulary';
import { catalogEditsPayloadSchema, resetCatalogExercisePayloadSchema } from './catalog-edits';
import { exerciseFormPayloadSchema } from './exercise-form';
import { updateSettingsPayloadSchema } from './update-settings';

// Payload schema per implemented kind. A kind joins the typed union by one row here and one
// applier in APPLIERS (the type system refuses a missing one), and, when its gesture has an «Отменить»,
// one describer in DESCRIBERS.

export const COMMAND_PAYLOADS = {
  [COMMAND_KIND.UpdateSettings]: updateSettingsPayloadSchema,
  [COMMAND_KIND.CreateExercise]: exerciseFormPayloadSchema,
  [COMMAND_KIND.SaveExercise]: exerciseFormPayloadSchema,
  [COMMAND_KIND.SaveCatalogExercise]: catalogEditsPayloadSchema,
  [COMMAND_KIND.ResetCatalogExercise]: resetCatalogExercisePayloadSchema,
  [COMMAND_KIND.RestoreCatalogExercise]: catalogEditsPayloadSchema,
} as const;

export type ImplementedKind = keyof typeof COMMAND_PAYLOADS;
export const IMPLEMENTED_KINDS = Object.keys(COMMAND_PAYLOADS) as readonly ImplementedKind[];
