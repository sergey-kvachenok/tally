import { z } from 'zod';

import { ENTITLEMENT_SOURCE, FEATURE, PLAN, TRIAL_GRANTED_ON } from './entitlement-constants';
import { nullableTimestampSchema, timestampSchema, uuidSchema } from './row-fields';

// Rows of the access-right tables (0010). Entitlements are written only by the server.

export const featureSchema = z.object({ key: z.enum(FEATURE), description: z.string() });
export type FeatureRow = z.infer<typeof featureSchema>;

export const planSchema = z.object({ key: z.enum(PLAN), name: z.string().min(1) });
export type PlanRow = z.infer<typeof planSchema>;

export const planFeatureSchema = z.object({ planKey: z.enum(PLAN), featureKey: z.enum(FEATURE) });
export type PlanFeature = z.infer<typeof planFeatureSchema>;

export const trialConfigSchema = z.object({
  id: uuidSchema,
  featureKey: z.enum(FEATURE).nullable(),
  planKey: z.enum(PLAN).nullable(),
  days: z.int().positive(),
  grantedOn: z.enum(TRIAL_GRANTED_ON),
  active: z.boolean(),
});
export type TrialConfig = z.infer<typeof trialConfigSchema>;

export const entitlementSchema = z.object({
  id: uuidSchema,
  userId: uuidSchema,
  featureKey: z.enum(FEATURE),
  validUntil: nullableTimestampSchema,
  source: z.enum(ENTITLEMENT_SOURCE),
  adminActionId: uuidSchema.nullable(),
  promoRedemptionId: uuidSchema.nullable(),
  grantedAt: timestampSchema,
  revokedAt: nullableTimestampSchema,
});
export type Entitlement = z.infer<typeof entitlementSchema>;

export const promoCodeSchema = z.object({
  code: z.string().regex(/^[A-Z0-9-]{4,32}$/),
  featureKey: z.enum(FEATURE).nullable(),
  planKey: z.enum(PLAN).nullable(),
  days: z.int().positive().nullable(),
  discountPercent: z.int().min(1).max(100).nullable(),
  playOfferId: z.string().nullable(),
  validFrom: timestampSchema,
  validUntil: timestampSchema,
  maxRedemptions: z.int().positive().nullable(),
  active: z.boolean(),
});
export type PromoCode = z.infer<typeof promoCodeSchema>;

export const promoRedemptionSchema = z.object({
  id: uuidSchema,
  code: promoCodeSchema.shape.code,
  userId: uuidSchema,
  redeemedAt: timestampSchema,
  entitlementId: uuidSchema,
});
export type PromoRedemption = z.infer<typeof promoRedemptionSchema>;
