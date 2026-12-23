import type { LibraryExercise } from './library';
import { madeOnce } from './made-once';
import { normalized } from './search';

// «Возможно, это: …» (requirements 4.6): how much of two names is the same, by the pairs of
// neighbouring letters they share. The case, the spaces and the signs do not count.

/** The least similarity the row is shown at: 80% of the letters (requirements 4.6). */
const LOOKALIKE_LEAST = 0.8;

type LetterPairs = {
  /** How many times each pair stands in the name. */
  readonly counts: ReadonlyMap<string, number>;
  readonly total: number;
};

/** A letter of any alphabet has two cases. */
const isLetterOrDigit = (sign: string): boolean =>
  sign.toLowerCase() !== sign.toUpperCase() || /\d/.test(sign);

const letterPairs = (name: string): LetterPairs => {
  const signs = Array.from(normalized(name)).filter(isLetterOrDigit);
  const counts = new Map<string, number>();
  signs.slice(1).forEach((sign, n) => {
    const pair = `${signs[n] ?? ''}${sign}`;
    counts.set(pair, (counts.get(pair) ?? 0) + 1);
  });
  return { counts, total: Math.max(signs.length - 1, 0) };
};

/** The part of the pairs of both names that is in both: 1 for the same letters, 0 for none. */
const similarity = (one: LetterPairs, other: LetterPairs): number => {
  if (one.total === 0 || other.total === 0) return 0;
  let shared = 0;
  for (const [pair, count] of one.counts) shared += Math.min(count, other.counts.get(pair) ?? 0);
  return (2 * shared) / (one.total + other.total);
};

/** A typed name is compared with each at every letter: theirs are read once. */
const pairsOf = madeOnce(({ name }: LibraryExercise) => letterPairs(name));

/** The exercise whose name is the most like `name`, if any is like enough. */
export const lookalikeOf = (
  exercises: readonly LibraryExercise[],
  name: string,
): LibraryExercise | undefined => {
  const typed = letterPairs(name);
  let best: LibraryExercise | undefined;
  let most = 0;
  for (const exercise of exercises) {
    const similar = similarity(typed, pairsOf(exercise));
    if (similar <= most) continue;
    most = similar;
    best = exercise;
  }
  return most >= LOOKALIKE_LEAST ? best : undefined;
};
