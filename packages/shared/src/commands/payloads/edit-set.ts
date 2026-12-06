import type { z } from 'zod';

import { patchPayload, setEditableShape, setRefShape } from './fields';

/** EditSet: changes the given fields only; the inverse carries their previous values. */
export const editSetPayloadSchema = patchPayload(setRefShape, setEditableShape);
export type EditSetPayload = z.infer<typeof editSetPayloadSchema>;
