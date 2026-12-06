import { z } from 'zod';

import { UI_EVENT_KIND } from './event-constants';
import { timestampSchema, uuidSchema } from './row-fields';

export const UI_EVENT_NAME_MAX_LENGTH = 80;

/** Row of `ui_events` (0009): screen and tap events, user id only. */
export const uiEventSchema = z.object({
  id: uuidSchema,
  userId: uuidSchema,
  deviceId: uuidSchema,
  kind: z.enum(UI_EVENT_KIND),
  screen: z.string().min(1).max(UI_EVENT_NAME_MAX_LENGTH),
  element: z.string().max(UI_EVENT_NAME_MAX_LENGTH).nullable(),
  occurredAt: timestampSchema,
});
export type UiEvent = z.infer<typeof uiEventSchema>;
