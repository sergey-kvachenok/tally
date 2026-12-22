// What the live check may print of a failure. An error of its own says what was expected in fixed
// words; any other one (a parser's, a library's) can quote an answer of the server, so only its name
// is told.

export class CheckError extends Error {
  override readonly name = 'CheckError';
}

/** Fails the check, unless `isTrue`, with what was expected. */
export const expect = (isTrue: boolean, expected: string): void => {
  if (!isTrue) throw new CheckError(`expected: ${expected}`);
};

export const printableReason = (error: unknown): string => {
  if (error instanceof CheckError) return error.message;
  return `an unexpected ${error instanceof Error ? error.name : 'failure'}`;
};

const CODE = /^\w{1,40}$/;

/** An error code the server answered (a SQLSTATE, a PostgREST or an auth code), if it is one. */
export const printableCode = (code: unknown): string =>
  typeof code === 'string' && CODE.test(code) ? code : 'none readable';
