import { describe, expect, it } from 'vitest';

import { CLIENT_TS_CORPUS } from '../testing/corpora';
import { commandEnvelopeSchema } from './envelope';

// The phone's half of the clientTs twin: the envelope's clientTs accepts exactly the corpus's
// accepted strings. The server's half: supabase/tests/client-ts-corpus.test.ts.

describe("the envelope's clientTs", () => {
  it.each(CLIENT_TS_CORPUS.map(({ value, accepted }) => [JSON.stringify(value), value, accepted]))(
    '%s is accepted: %s',
    (_label, value, accepted) => {
      expect(commandEnvelopeSchema.shape.clientTs.safeParse(value).success).toBe(accepted);
    },
  );
});
