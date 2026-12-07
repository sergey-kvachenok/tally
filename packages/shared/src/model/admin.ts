import { z } from 'zod';

import { ADMIN_ACTION } from './entitlement-constants';
import { textSchema, timestampSchema, uuidSchema } from './row-fields';

export const ADMIN_REASON_MAX_LENGTH = 500;

/** Row of `admin_users` (0002): the administrator list; read only by is_admin(). */
export const adminUserSchema = z.object({
  userId: uuidSchema,
  addedAt: timestampSchema,
  note: textSchema.nullable(),
});
export type AdminUser = z.infer<typeof adminUserSchema>;

/** Row of `admin_actions` (0010): who, when, what, why. Written only by admin_* functions. */
export const adminActionSchema = z.object({
  id: uuidSchema,
  adminUserId: uuidSchema,
  targetUserId: uuidSchema,
  action: z.enum(ADMIN_ACTION),
  reason: textSchema.min(1).max(ADMIN_REASON_MAX_LENGTH),
  createdAt: timestampSchema,
});
export type AdminActionRow = z.infer<typeof adminActionSchema>;
