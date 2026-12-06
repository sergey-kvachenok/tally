import { z } from 'zod';

import { USER_STATUS } from './constants';
import { ENTITLEMENT_SOURCE, FEATURE } from './entitlement-constants';
import { nullableTimestampSchema, timestampSchema, uuidSchema } from './row-fields';

/** `v_user_entitlements` (0013): the rights in force, cached on the phone for can(feature). */
export const userEntitlementSchema = z.object({
  userId: uuidSchema,
  featureKey: z.enum(FEATURE),
  validUntil: nullableTimestampSchema,
  source: z.enum(ENTITLEMENT_SOURCE),
  grantedAt: timestampSchema,
});
export type UserEntitlement = z.infer<typeof userEntitlementSchema>;

/** `v_admin_user_summary` (0013): one row per user, visible to administrators only. */
export const adminUserSummarySchema = z.object({
  userId: uuidSchema,
  createdAt: timestampSchema,
  status: z.enum(USER_STATUS),
  deletedAt: nullableTimestampSchema,
  signInMethods: z.string().nullable(),
  features: z.string().nullable(),
  workouts: z.int().nonnegative(),
  lastActivityAt: nullableTimestampSchema,
  voiceRequestsToday: z.int().nonnegative(),
});
export type AdminUserSummary = z.infer<typeof adminUserSummarySchema>;
