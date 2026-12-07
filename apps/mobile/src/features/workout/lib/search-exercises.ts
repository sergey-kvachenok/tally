import { nameIn } from '@tally/shared/i18n';
import type { Locale } from '@tally/shared/model';

import type { ExerciseOption } from '@/lib/library/exercise-option';

// The search sheet's filter: every name (all three languages) and every synonym, case and "ё"
// ignored; names that start with the query first, then by name in the reader's language. Texts
// are normalized once when the sheet opens (prepareOptions), never per keystroke.

const normalize = (text: string): string => text.trim().toLocaleLowerCase().replaceAll('ё', 'е');

export type PreparedOption = {
  readonly option: ExerciseOption;
  /** The name in the reader's language. */
  readonly label: string;
  readonly texts: readonly string[];
};

export const prepareOptions = (
  options: readonly ExerciseOption[],
  locale: Locale,
): readonly PreparedOption[] =>
  options.map((option) => ({
    option,
    label: nameIn(locale, option.name),
    texts: [option.name.fallback, ...Object.values(option.name.names), ...option.synonyms].map(
      normalize,
    ),
  }));

export type SearchResult = {
  readonly options: readonly PreparedOption[];
  /** No option is named exactly like the query: "Create „…“" is offered. */
  readonly canCreate: boolean;
};

export const searchExercises = (
  prepared: readonly PreparedOption[],
  query: string,
  locale: Locale,
): SearchResult => {
  const q = normalize(query);
  const matches = prepared.filter((p) => q === '' || p.texts.some((t) => t.includes(q)));
  const starts = (p: PreparedOption) => (p.texts.some((t) => t.startsWith(q)) ? 0 : 1);
  const sorted = [...matches].sort(
    (a, b) => starts(a) - starts(b) || a.label.localeCompare(b.label, locale),
  );
  const exact = prepared.some((p) => p.texts.includes(q));
  return { options: sorted, canCreate: q !== '' && !exact };
};
