import { z } from 'zod';

import { uiEventSchema } from '../../model/ui-event';

/** LogUiEvent (priority low): one screen or tap event; the device comes from the envelope. */
export const logUiEventPayloadSchema = z.strictObject({
  eventId: uiEventSchema.shape.id,
  ...uiEventSchema.pick({ kind: true, screen: true, element: true, occurredAt: true }).shape,
});
export type LogUiEventPayload = z.infer<typeof logUiEventPayloadSchema>;
