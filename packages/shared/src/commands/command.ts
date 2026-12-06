import { z } from 'zod';

import { commandEnvelopeSchema } from './envelope';
import { COMMAND_PAYLOADS, IMPLEMENTED_KINDS, type ImplementedKind } from './payloads';

// The typed command: the envelope with `kind` narrowed to one implemented kind and the
// payload of that kind. Unknown keys are refused at both levels. Kinds of the vocabulary that
// no slice has implemented yet still parse with commandEnvelopeSchema (audit shape only).

const envelopeShape = commandEnvelopeSchema.omit({ kind: true, payload: true }).shape;

const variantOf = <K extends ImplementedKind>(kind: K) =>
  z.strictObject({ ...envelopeShape, kind: z.literal(kind), payload: COMMAND_PAYLOADS[kind] });

type VariantSchema<K extends ImplementedKind> = ReturnType<typeof variantOf<K>>;
type AnyVariantSchema = { [K in ImplementedKind]: VariantSchema<K> }[ImplementedKind];

// The options are built from the registry, so adding a kind never edits this file; the cast
// only restores the tuple type z.discriminatedUnion needs (the registry is never empty).
export const knownCommandSchema = z.discriminatedUnion(
  'kind',
  IMPLEMENTED_KINDS.map(variantOf) as unknown as [AnyVariantSchema, ...AnyVariantSchema[]],
);

export type Command = z.infer<typeof knownCommandSchema>;
export type CommandOf<K extends ImplementedKind> = Extract<Command, { kind: K }>;
export type PayloadOf<K extends ImplementedKind> = CommandOf<K>['payload'];

/** The envelope fields dispatch fills; an applier never invents them. */
export type CommandEnvelopeFields = Pick<
  Command,
  'commandId' | 'clientTs' | 'deviceId' | 'source' | 'priority'
>;

/** An inverse as an applier returns it: kind + payload; dispatch adds a fresh envelope. */
export type InverseCommand = {
  [K in ImplementedKind]: Pick<CommandOf<K>, 'kind' | 'payload'>;
}[ImplementedKind];

/** Completes an inverse (or any kind + payload) with the envelope dispatch created. */
export const withEnvelope = (
  inverse: InverseCommand,
  envelope: CommandEnvelopeFields,
): Command => ({ ...envelope, ...inverse });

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
