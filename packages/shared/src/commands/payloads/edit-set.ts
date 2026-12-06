import { z } from 'zod';

import { patchPayload, setEditableShape, setRefShape } from './fields';
import { lostSetSchema } from './lost-set';

/**
 * EditSet: changes the given fields only; the inverse carries their previous values.
 * `restore` (the set as this phone had it) brings the set back if another device removed it.
 */
export const editSetPayloadSchema = patchPayload(
  { ...setRefShape, restore: z.exactOptional(lostSetSchema) },
  setEditableShape,
);
export type EditSetPayload = z.infer<typeof editSetPayloadSchema>;
