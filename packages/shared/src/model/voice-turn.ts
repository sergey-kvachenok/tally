import { z } from 'zod';

import { LOCALES } from './constants';
import { VOICE_OUTCOME, VOICE_PATH } from './event-constants';
import { textSchema, timestampSchema, uuidSchema } from './row-fields';

export const VOICE_TEXT_MAX_LENGTH = 1000;

/** Row of `voice_turns` (0009): one conversation per workout; audio is never stored. */
export const voiceTurnSchema = z.object({
  id: uuidSchema,
  userId: uuidSchema,
  workoutId: uuidSchema,
  turnNo: z.int().positive(),
  locale: z.enum(LOCALES),
  text: textSchema.max(VOICE_TEXT_MAX_LENGTH),
  path: z.enum(VOICE_PATH),
  proposedKind: z.string().nullable(),
  proposedCommandId: uuidSchema.nullable(),
  outcome: z.enum(VOICE_OUTCOME),
  finalCommandId: uuidSchema.nullable(),
  createdAt: timestampSchema,
});
export type VoiceTurn = z.infer<typeof voiceTurnSchema>;

/** Row of `voice_quota`: requests of the online path per user per day. */
export const voiceQuotaSchema = z.object({
  userId: uuidSchema,
  day: z.iso.date(),
  requests: z.int().nonnegative(),
});
export type VoiceQuota = z.infer<typeof voiceQuotaSchema>;
