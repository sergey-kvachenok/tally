import type { LibraryGroup } from '@tally/shared/model';

import { LIST_GROUPS, listGroupOf } from './groups';
import type { LibraryExercise } from './library';

// The search of the library (requirements 4.3), in the names and synonyms of one language.

export type FoundExercise = {
  readonly id: string;
  /** The synonym that matched when the name did not. */
  readonly synonym: string | null;
};
export type FoundGroup = { readonly group: LibraryGroup; readonly found: readonly FoundExercise[] };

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
 * What `query` finds, by group: the groups in their order, the exercises in the order of `exercises`.
 * An exercise named exactly as typed comes first in its group, and its group first.
 */
export const search = (
  exercises: readonly LibraryExercise[],
  query: string,
): readonly FoundGroup[] => {
  const words = wordsOf(query);
  const typed = words.join(' ');
  const exact = new Map<LibraryGroup, FoundExercise[]>();
  const others = new Map<LibraryGroup, FoundExercise[]>();
  for (const exercise of exercises) {
    const found = match(exercise, words);
    if (found === null) continue;
    const groups = normalized(exercise.name) === typed ? exact : others;
    const group = listGroupOf(exercise);
    groups.set(group, [...(groups.get(group) ?? []), found]);
  }
  const named = LIST_GROUPS.filter((group) => exact.has(group));
  const rest = LIST_GROUPS.filter((group) => !exact.has(group) && others.has(group));
  return [...named, ...rest].map((group) => ({
    group,
    found: [...(exact.get(group) ?? []), ...(others.get(group) ?? [])],
  }));
};
