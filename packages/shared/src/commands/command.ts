import { z } from 'zod';

import { COMMAND_PAYLOADS, IMPLEMENTED_KINDS, type ImplementedKind } from './payloads';

// The typed command: a kind and the payload of that kind, and nothing else. Unknown keys are refused
// at both levels. What undoes a command is a command too.

const variantOf = <K extends ImplementedKind>(kind: K) =>
  z.strictObject({ kind: z.literal(kind), payload: COMMAND_PAYLOADS[kind] });

type VariantSchema<K extends ImplementedKind> = ReturnType<typeof variantOf<K>>;
type AnyVariantSchema = { [K in ImplementedKind]: VariantSchema<K> }[ImplementedKind];

// The options are built from the registry, so adding a kind never edits this file; the cast
// only restores the tuple type z.discriminatedUnion needs (the registry is never empty).
const knownCommandSchema = z.discriminatedUnion(
  'kind',
  IMPLEMENTED_KINDS.map(variantOf) as unknown as [AnyVariantSchema, ...AnyVariantSchema[]],
);

export type Command = z.infer<typeof knownCommandSchema>;
export type CommandOf<K extends ImplementedKind> = Extract<Command, { kind: K }>;
export type PayloadOf<K extends ImplementedKind> = CommandOf<K>['payload'];

export type ParseIssue = { readonly path: string; readonly message: string };
export type ParseResult =
  | { readonly ok: true; readonly command: Command }
  | { readonly ok: false; readonly issues: readonly ParseIssue[] };

/** Validates an unknown value as a typed command; never throws. */
export const parseCommand = (input: unknown): ParseResult => {
  const parsed = knownCommandSchema.safeParse(input);
  if (parsed.success) return { ok: true, command: parsed.data };
  return {
    ok: false,
    issues: parsed.error.issues.map((issue) => ({
      path: issue.path.map(String).join('.'),
      message: issue.message,
    })),
  };
};
