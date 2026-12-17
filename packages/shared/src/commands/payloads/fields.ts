import { z } from 'zod';

// The patch payload shape every "change these fields" command shares.

export const EMPTY_PATCH_MESSAGE = 'empty_patch';
type ExactOptionalShape<P extends z.ZodRawShape> = { [K in keyof P]: z.ZodExactOptional<P[K]> };

/** Every field optional but never `undefined`: a key is either absent or a real value. */
const exactOptionalShape = <P extends z.ZodRawShape>(shape: P): ExactOptionalShape<P> =>
  Object.fromEntries(
    Object.entries(shape).map(([key, field]) => [key, z.exactOptional(field)]),
  ) as ExactOptionalShape<P>;

/**
 * A patch payload: the reference fields are required, the patch fields optional, and at least
 * one patch field must be present (an empty patch is refused, not ignored).
 */
export const patchPayload = <R extends z.ZodRawShape, P extends z.ZodRawShape>(ref: R, patch: P) =>
  z
    .strictObject({ ...ref, ...exactOptionalShape(patch) })
    .refine((value) => Object.keys(patch).some((key) => key in value), {
      error: EMPTY_PATCH_MESSAGE,
    });
