import { z } from 'zod';

import { setSchema } from '../../model/set';

/** RestoreSet (undo of DeleteSet): a full row snapshot, restored as it was. */
export const restoreSetPayloadSchema = z.strictObject({ set: z.strictObject(setSchema.shape) });
export type RestoreSetPayload = z.infer<typeof restoreSetPayloadSchema>;
