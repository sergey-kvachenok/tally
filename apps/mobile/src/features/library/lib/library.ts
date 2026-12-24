import {
  catalogFields,
  CARDIO_LIST,
  exerciseAsEdited,
  type Group,
  groupsInOrder,
  isLiveGroup,
  listOf,
  type Recording,
  WITHOUT_GROUP_LIST,
} from '@tally/shared/exercise';
import { compareNames } from '@tally/shared/i18n';
import {
  cardioFieldsOf,
  cardioFlagsOf,
  type Exercise,
  type ExerciseEdits,
  FALLBACK_LOCALE,
  type GroupFields,
  type GroupKey,
  groupPartOf,
  type Locale,
} from '@tally/shared/model';

import type { Catalog, CatalogExercise } from '@/lib/db/catalog-view';
import type { Projection } from '@/lib/store/app-state';

import { madeOnce } from './made-once';

/** An exercise of the library in one language: of the catalog as the user has it, or the user's own. */
export type LibraryExercise = GroupFields &
  Recording & {
    readonly id: string;
    readonly name: string;
    /** The other names a search finds it by. */
    readonly synonyms: readonly string[];
  };

/** A list of the library: a group, cardio, or the exercises without a group (requirements 2.2). */
export type LibraryList = {
  readonly group: Group;
  /** What it lists. All of them are in the archive when the group is. */
  readonly exercises: readonly LibraryExercise[];
  /** Those of its exercises that are in the archive by themselves: it does not list them. */
  readonly archived: readonly LibraryExercise[];
};

export type Library = {
  /** In their order; those of the groups in the archive too. */
  readonly lists: readonly LibraryList[];
  /**
   * What is outside the archive, by name, in the alphabet of the language: every list of exercises keeps
   * this order.
   */
  readonly exercises: readonly LibraryExercise[];
};

/** What of the user's a library is made of, as the store has it. */
export type LibraryRows = Pick<
  Projection,
  | 'exercises'
  | 'exerciseEdits'
  | 'archivedExercises'
  | 'ownGroups'
  | 'groupPlaces'
  | 'archivedGroups'
>;
type OwnExercises = LibraryRows['exercises'];
type CatalogEditsRows = LibraryRows['exerciseEdits'];

const grouped = madeOnce((own: LibraryRows['ownGroups']) =>
  madeOnce((places: LibraryRows['groupPlaces']) =>
    madeOnce((archived: LibraryRows['archivedGroups']) =>
      groupsInOrder({
        own: Object.values(own),
        places: Object.values(places),
        archived: Object.values(archived),
      }),
    ),
  ),
);

/** Every group of the user in their order: the same object while its rows are. */
export const groupsOf = ({
  ownGroups,
  groupPlaces,
  archivedGroups,
}: LibraryRows): readonly Group[] => grouped(ownGroups)(groupPlaces)(archivedGroups);

/** What the library has a list and a screen of: the groups, cardio, and what is without a group. */
const listGroups = (groups: readonly Group[]): readonly Group[] => [
  ...groups,
  CARDIO_LIST,
  WITHOUT_GROUP_LIST,
];

export const listGroupIn = (rows: LibraryRows, key: GroupKey): Group | undefined =>
  listGroups(groupsOf(rows)).find((group) => group.key === key);

/** What an exercise is in the archive with: by itself first, or its group; null: it is not there. */
export type InArchive =
  { readonly kind: 'alone' } | { readonly kind: 'group'; readonly group: Group };

const archivedAlone = madeOnce(
  (rows: LibraryRows['archivedExercises']): ReadonlySet<string> =>
    new Set(Object.values(rows).map(({ exerciseSlug }) => exerciseSlug)),
);

const inArchiveOf = (
  archivedRows: LibraryRows['archivedExercises'],
  id: string,
  list: Group,
): InArchive | null => {
  if (archivedAlone(archivedRows).has(id)) return { kind: 'alone' };
  return list.isArchived ? { kind: 'group', group: list } : null;
};

/** What of an exercise says which numbers its sets have. */
const recordingOf = (exercise: Recording): Recording => ({
  type: exercise.type,
  ...cardioFlagsOf(cardioFieldsOf(exercise)),
});

type InLocale<T> = (locale: Locale) => T;

/** Makes a value per language once. */
const perLocale = <T>(make: InLocale<T>): InLocale<T> => {
  const made = new Map<Locale, T>();
  return (locale) => {
    const known = made.get(locale) ?? make(locale);
    made.set(locale, known);
    return known;
  };
};

type ById = ReadonlyMap<string, LibraryExercise>;

/**
 * An exercise of the catalog under the user's edits of it. A renamed one is found by its catalog name
 * too (requirements 4.3).
 */
const asListed = (
  entry: CatalogExercise,
  locale: Locale,
  edits?: ExerciseEdits,
): LibraryExercise => {
  const catalog = catalogFields(entry, locale);
  const exercise = exerciseAsEdited(catalog, edits);
  const { name } = exercise;
  const synonyms = entry.synonyms[locale];
  return {
    id: entry.slug,
    ...recordingOf(exercise),
    ...groupPartOf(exercise),
    name,
    synonyms: name === catalog.name ? synonyms : [catalog.name, ...synonyms],
  };
};

const ofCatalog = madeOnce((catalog: Catalog) =>
  perLocale(
    (locale): ById => new Map(catalog.map((entry) => [entry.slug, asListed(entry, locale)])),
  ),
);

/** The exercises of the catalog the user has a row of, as they are with it. */
const ofEdits = madeOnce((catalog: Catalog) =>
  madeOnce((edits: CatalogEditsRows) =>
    perLocale((locale): ById => {
      const rows = new Map(Object.values(edits).map((row) => [row.exerciseSlug, row]));
      return new Map(
        catalog.flatMap((entry) => {
          const row = rows.get(entry.slug);
          return row === undefined ? [] : [[entry.slug, asListed(entry, locale, row)]];
        }),
      );
    }),
  ),
);

const ofOwn = madeOnce((exercise: Exercise): LibraryExercise => ({
  id: exercise.id,
  ...recordingOf(exercise),
  ...groupPartOf(exercise),
  name: exercise.name,
  synonyms: [],
}));

const retiredIn = madeOnce(
  (catalog: Catalog): ReadonlySet<string> =>
    new Set(catalog.filter(({ isRetired }) => isRetired).map(({ slug }) => slug)),
);

/** Every exercise there is to choose, by name; a retired one is not (`exerciseIn` still knows it). */
const everyExercise = madeOnce((catalog: Catalog) =>
  madeOnce((own: OwnExercises) =>
    madeOnce((edits: CatalogEditsRows) =>
      perLocale((locale): readonly LibraryExercise[] =>
        [
          ...new Map([...ofCatalog(catalog)(locale), ...ofEdits(catalog)(edits)(locale)]).values(),
          ...Object.values(own).map(ofOwn),
        ]
          .filter(({ id }) => !retiredIn(catalog).has(id))
          .sort((a, b) => compareNames(locale, a.name, b.name)),
      ),
    ),
  ),
);

/** The one place that joins the library and the archive (requirements 4.9). */
const libraries = madeOnce((exercises: readonly LibraryExercise[]) =>
  madeOnce((groups: readonly Group[]) =>
    madeOnce((archivedRows: LibraryRows['archivedExercises']): Library => {
      const lists = listGroups(groups).map((group) => ({
        group,
        exercises: [] as LibraryExercise[],
        archived: [] as LibraryExercise[],
      }));
      const byKey = new Map(lists.map((list) => [list.group.key, list]));
      const shown = exercises.filter((exercise) => {
        const group = listOf(groups, exercise);
        const list = byKey.get(group.key);
        const inArchive = inArchiveOf(archivedRows, exercise.id, group);
        (inArchive?.kind === 'alone' ? list?.archived : list?.exercises)?.push(exercise);
        return inArchive === null;
      });
      return { lists, exercises: shown };
    }),
  ),
);

/** The library in a language, made once: the same object while its rows and the language are the same. */
export const libraryIn = (catalog: Catalog, rows: LibraryRows, locale: Locale): Library =>
  libraries(everyExercise(catalog)(rows.exercises)(rows.exerciseEdits)(locale))(groupsOf(rows))(
    rows.archivedExercises,
  );

/** The part of a library that is made of the exercises `keeps` says, in the same order. */
export const libraryWhere = (
  keeps: (exercise: LibraryExercise) => boolean,
): ((library: Library) => Library) =>
  madeOnce(({ lists, exercises }: Library) => ({
    lists: lists.map((list) => ({
      group: list.group,
      exercises: list.exercises.filter(keeps),
      archived: list.archived.filter(keeps),
    })),
    exercises: exercises.filter(keeps),
  }));

/** One exercise, in the archive or not, and a retired one of the catalog too. */
export const exerciseIn = (
  catalog: Catalog,
  { exercises, exerciseEdits }: LibraryRows,
  id: string,
  locale: Locale,
): LibraryExercise | undefined => {
  const row = exercises[id];
  if (row !== undefined) return ofOwn(row);
  return ofEdits(catalog)(exerciseEdits)(locale).get(id) ?? ofCatalog(catalog)(locale).get(id);
};

/** The list of an exercise now; undefined when there is no such exercise. Its group is the same in every language. */
const listNow = (catalog: Catalog, rows: LibraryRows, id: string): Group | undefined => {
  const exercise = exerciseIn(catalog, rows, id, FALLBACK_LOCALE);
  return exercise && listOf(groupsOf(rows), exercise);
};

/** Where the library lists an exercise now; undefined when there is no such exercise. */
export const listKeyIn = (catalog: Catalog, rows: LibraryRows, id: string): GroupKey | undefined =>
  listNow(catalog, rows, id)?.key;

/** What the exercise is in the archive with; null also when there is no such exercise. */
export const archiveOf = (catalog: Catalog, rows: LibraryRows, id: string): InArchive | null => {
  const list = listNow(catalog, rows, id);
  return list === undefined ? null : inArchiveOf(rows.archivedExercises, id, list);
};

/** The lists outside the archive: what the tiles and a search are made of. */
export const liveLists = ({ lists }: Library): readonly LibraryList[] =>
  lists.filter(({ group }) => isLiveGroup(group));

/** How many groups and exercises went to the archive by themselves: what its screen lists. */
export const archiveCount = ({ lists }: Library): number =>
  lists.reduce(
    (count, { group, archived }) => count + archived.length + (group.isArchived ? 1 : 0),
    0,
  );
