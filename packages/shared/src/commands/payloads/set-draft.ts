import type { z } from 'zod';

import { draftValuesSchema } from '../../model/workout-draft';
import { patchPayload, setRefShape } from './fields';

/**
 * SetDraft (local): values typed or spoken into the active row before "✓", any of the LogSet
 * values; only the given ones change, null = back to the placeholder. "✓" logs the draft as is.
 */
export const setDraftPayloadSchema = patchPayload(setRefShape, draftValuesSchema.shape);
export type SetDraftPayload = z.infer<typeof setDraftPayloadSchema>;
