import type { z } from 'zod';

import { setSchema } from '../../model/set';
import { patchPayload, setRefShape } from './fields';

/** SetDraft (local): values typed into the active row before "✓"; null = back to the placeholder. */
export const setDraftPayloadSchema = patchPayload(
  setRefShape,
  setSchema.pick({ weightKg: true, reps: true }).shape,
);
export type SetDraftPayload = z.infer<typeof setDraftPayloadSchema>;
