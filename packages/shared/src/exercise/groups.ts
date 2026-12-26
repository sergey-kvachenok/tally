import { type LibraryGroup, WITHOUT_GROUP } from '../model/app-routes';
import { EXERCISE_TYPE, type ExerciseType } from '../model/exercise-constants';
import {
  type ArchivedGroup,
  type GroupFields,
  type GroupKey,
  groupKeyOf,
  type GroupPlace,
  MUSCLE_GROUPS,
  type OwnGroup,
} from '../model/group';
import { hasGroup } from './exercise-type';

// The groups of the library, of both kinds, as the rows of an account say them (requirements 2.2, 4.1,
// 4.8, 4.9): which there are, their order, which are in the archive and which one something is in.

export type Group = {
  readonly key: GroupKey;
  /** The name of an own group; a muscle group has one in each language (i18n/group-names.ts). */
  readonly ownName: string | null;
  readonly isArchived: boolean;
};

const ofApp = (key: LibraryGroup): Group => ({ key, ownName: null, isArchived: false });
/** Where the library lists what is in no group (requirements 2.2): cardio, and the others. */
export const CARDIO_LIST = ofApp(EXERCISE_TYPE.Cardio);
export const WITHOUT_GROUP_LIST = ofApp(WITHOUT_GROUP);

/** The rows about groups an account has. */
export type GroupRows = {
  readonly own: readonly OwnGroup[];
  readonly places: readonly GroupPlace[];
  readonly archived: readonly ArchivedGroup[];
};

const keysOf = (rows: readonly GroupFields[]): readonly (GroupKey | null)[] => rows.map(groupKeyOf);

/** Without a row a muscle group has the place of requirements 2.2. */
const placesOf = (rows: readonly GroupPlace[]): ReadonlyMap<GroupKey | null, number> =>
  new Map([
    ...MUSCLE_GROUPS.map((group, place) => [group, place] as const),
    ...rows.map((row) => [groupKeyOf(row), row.position] as const),
  ]);

/** Every group in its order, those in the archive too: they keep their places. */
export const groupsInOrder = ({ own, places, archived }: GroupRows): readonly Group[] => {
  const inArchive = new Set(keysOf(archived));
  const known = placesOf(places);
  const placeOf = ({ key }: Group): number => known.get(key) ?? Number.POSITIVE_INFINITY;
  const named = [
    ...MUSCLE_GROUPS.map((key) => ({ key, ownName: null })),
    ...own.map(({ id, name }) => ({ key: id, ownName: name })),
  ];
  return named
    .map((group): Group => ({ ...group, isArchived: inArchive.has(group.key) }))
    .sort((a, b) =>
      placeOf(a) === placeOf(b) ? (a.key < b.key ? -1 : 1) : placeOf(a) - placeOf(b),
    );
};

/** Whether the library shows it: a group in the archive is only on the archive's own screens. */
export const isLiveGroup = (group: Group): boolean => !group.isArchived;

/** A group that gets another place. */
type MovedGroup = { readonly key: GroupKey; readonly place: number };

/**
 * What puts the live groups in the order `keys`, which names each of them once: the groups whose place
 * changes, with their new ones. A group in the archive keeps its turn among all of them, so it comes back
 * where it stood (requirements «4.1а»). The turns keep the places they have; one that has none, or not a
 * later one than the turn before it, gets the next.
 */
export const movedGroups = (rows: GroupRows, keys: readonly GroupKey[]): readonly MovedGroup[] => {
  const turns = groupsInOrder(rows).map(({ key }) => key);
  const live = new Set(keys);
  const inTurn = keys.values();
  const order = turns.map((key) => (live.has(key) ? (inTurn.next().value ?? key) : key));
  if (order.every((key, turn) => key === turns[turn])) return [];
  const known = placesOf(rows.places);
  let least = 0;
  return order.flatMap((key, turn) => {
    const place = Math.max(least, known.get(turns[turn] ?? key) ?? least);
    least = place + 1;
    return known.get(key) === place ? [] : [{ key, place }];
  });
};

/** The place of a new group: after every other. */
export const nextGroupPlace = (places: readonly GroupPlace[]): number =>
  Math.max(...placesOf(places).values()) + 1;

/**
 * The group something is in; null: in none. An own group whose row is not there is none too: the tables
 * refuse such a reference only from step 3b (decisions/local-data.md, "The database refuses what is
 * wrong").
 */
export const groupOf = (groups: readonly Group[], fields: GroupFields): Group | null => {
  const key = groupKeyOf(fields);
  return groups.find((group) => group.key === key) ?? null;
};

/** Whether an exercise may be put into it: a form offers no other group, and a command takes no other. */
export const takesExercises = (group: Group): boolean => !group.isArchived;

/** Whether what `fields` say the group of is in the archive with it. */
export const isGroupArchived = (groups: readonly Group[], fields: GroupFields): boolean =>
  groupOf(groups, fields)?.isArchived ?? false;

/**
 * Where an exercise of a list goes when it comes back from the archive by itself: not to a group that is
 * in the archive too (requirements 4.9).
 */
export const listAfterReturn = (list: Group): Group =>
  list.isArchived ? WITHOUT_GROUP_LIST : list;

/** Where the library lists an exercise: its group, those without one, or cardio. */
export const listOf = (
  groups: readonly Group[],
  { type, ...fields }: GroupFields & { readonly type: ExerciseType },
): Group => (hasGroup({ type }) ? (groupOf(groups, fields) ?? WITHOUT_GROUP_LIST) : CARDIO_LIST);
