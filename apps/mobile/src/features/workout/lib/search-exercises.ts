import { nameIn } from '@tally/shared/i18n';
import type { Locale } from '@tally/shared/model';

import type { ExerciseOption } from '@/lib/library/exercise-option';

// The search sheet's filter: every name (all three languages) and every synonym, case and "ё"
// ignored; names that start with the query first, then by name in the reader's language.

const normalize = (text: string): string => text.trim().toLocaleLowerCase().replaceAll('ё', 'е');

const textsOf = (option: ExerciseOption): readonly string[] => [
  option.name.fallback,
  ...Object.values(option.name.names),
  ...option.synonyms,
];

export type SearchResult = {
  readonly options: readonly ExerciseOption[];
  /** No option is named exactly like the query: "Create „…“" is offered. */
  readonly canCreate: boolean;
};

export const searchExercises = (
  options: readonly ExerciseOption[],
  query: string,
  locale: Locale,
): SearchResult => {
  const q = normalize(query);
  const label = (o: ExerciseOption) => normalize(nameIn(locale, o.name));
  const matches = options.filter(
    (o) => q === '' || textsOf(o).some((t) => normalize(t).includes(q)),
  );
  const starts = (o: ExerciseOption) =>
    textsOf(o).some((t) => normalize(t).startsWith(q)) ? 0 : 1;
  const sorted = [...matches].sort(
    (a, b) => starts(a) - starts(b) || label(a).localeCompare(label(b), locale),
  );
  const exact = options.some((o) => textsOf(o).some((t) => normalize(t) === q));
  return { options: sorted, canCreate: q !== '' && !exact };
};
