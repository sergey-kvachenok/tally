import type { Group } from '@tally/shared/exercise';

import type { Library, LibraryExercise } from './library';

// The search of the library (requirements 4.3), in the names and synonyms of one language.

export type FoundExercise = {
  readonly id: string;
  /** The synonym that matched when the name did not. */
  readonly synonym: string | null;
};
export type FoundGroup = { readonly group: Group; readonly found: readonly FoundExercise[] };

/** A text as names are compared: without its case, and «ё» as «е». */
export const normalized = (text: string): string => text.toLowerCase().replaceAll('ё', 'е');
const wordsOf = (query: string): readonly string[] =>
  normalized(query)
    .split(/\s+/)
    .filter((word) => word !== '');

/** Whether a text was typed at all: spaces alone search for nothing. */
export const isSearch = (query: string): boolean => wordsOf(query).length > 0;

/** Every word stands in the name, or every word in one synonym. */
const match = (
  { id, name, synonyms }: LibraryExercise,
  words: readonly string[],
): FoundExercise | null => {
  const holds = (text: string): boolean => {
    const searched = normalized(text);
    return words.every((word) => searched.includes(word));
  };
  if (holds(name)) return { id, synonym: null };
  const synonym = synonyms.find(holds);
  return synonym === undefined ? null : { id, synonym };
};

/**
 * What `query` finds outside the archive, by group: the groups in their order, the exercises in theirs.
 * An exercise named exactly as typed comes first in its group, and its group first.
 */
export const search = ({ lists }: Library, query: string): readonly FoundGroup[] => {
  const words = wordsOf(query);
  const typed = words.join(' ');
  const named: FoundGroup[] = [];
  const rest: FoundGroup[] = [];
  for (const { group, exercises } of lists) {
    if (group.isArchived) continue;
    const exact: FoundExercise[] = [];
    const others: FoundExercise[] = [];
    for (const exercise of exercises) {
      const found = match(exercise, words);
      if (found !== null) (normalized(exercise.name) === typed ? exact : others).push(found);
    }
    const found = [...exact, ...others];
    if (found.length > 0) (exact.length > 0 ? named : rest).push({ group, found });
  }
  return [...named, ...rest];
};
