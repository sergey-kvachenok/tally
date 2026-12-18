// The HTTP statuses the sync reads from an answer, named once (HTTP's own values): the call's
// facts (server-call.ts), the halving of a batch (outbox-batch.ts) and the classes
// (outcome-class.ts) all read them from here.

export const HTTP_STATUS = {
  /** What supabase-js gives a request that got no answer: a failed fetch, an abort, a deadline. */
  NoAnswer: 0,
  SuccessMin: 200,
  SuccessMax: 299,
  Unauthorized: 401,
  PayloadTooLarge: 413,
  ServerErrorMin: 500,
} as const;
