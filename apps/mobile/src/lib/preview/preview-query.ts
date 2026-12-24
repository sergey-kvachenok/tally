// The preview URL's query and the page state that answers it (decisions/platform.md). No
// imports: scripts/screenshots.mjs reads this file directly, so it builds its URLs and checks
// its pages with the same keys the preview parses and writes.

/** Query keys of a preview URL: the theme, the mode, the state of the sync and the workout it opens with. */
export const PREVIEW_QUERY = {
  Theme: 'theme',
  Mode: 'mode',
  Sync: 'sync',
  Workout: 'workout',
} as const;
type PreviewQueryKey = (typeof PREVIEW_QUERY)[keyof typeof PREVIEW_QUERY];

/** A preview's selection as the URL carries it: one value per query key. */
type PreviewSelection = Readonly<Record<PreviewQueryKey, string>>;

/** The own groups of a preview: two that are in the library, one with an exercise, and one in the archive. */
export const PREVIEW_GROUP = {
  Own: '00000000-0000-4000-8000-000000000111',
  Empty: '00000000-0000-4000-8000-000000000112',
  Archived: '00000000-0000-4000-8000-000000000113',
} as const;

/** The own exercises of a preview: one in a group, one without, one of cardio, one of the group in the archive and one of an own group. */
export const PREVIEW_EXERCISE = {
  InGroup: '00000000-0000-4000-8000-000000000101',
  WithoutGroup: '00000000-0000-4000-8000-000000000102',
  Cardio: '00000000-0000-4000-8000-000000000103',
  InOwnGroup: '00000000-0000-4000-8000-000000000104',
  InArchivedGroup: '00000000-0000-4000-8000-000000000105',
} as const;

/** The exercises of the catalog a preview opens: two as the catalog has them, one the user renamed and edited, and one in the archive. */
export const PREVIEW_CATALOG = {
  Untouched: 'deadlift',
  Squat: 'back-squat',
  Edited: 'barbell-bench-press',
  Archived: 'leg-press',
} as const;

/** What the user of a preview calls the own exercise of a group, the renamed one of the catalog, and the own groups. */
export const PREVIEW_NAME = {
  InGroup: 'Тяга в Смите к поясу',
  Edited: 'Жим лёжа с паузой',
  OwnGroup: 'Мои базовые',
  ArchivedGroup: 'Старая программа',
} as const;

/** What a preview shows of the sync: nothing to say, or a refused change with and without a network. */
export const PREVIEW_SYNC = {
  Sent: 'sent',
  Refused: 'refused',
  RefusedOffline: 'refused-offline',
} as const;
export type PreviewSync = (typeof PREVIEW_SYNC)[keyof typeof PREVIEW_SYNC];

/**
 * The running workout of a preview: none; one without exercises; one exercise at its first, a middle and
 * its last set, and one with nothing in its sets; and several exercises, the first finished, the second
 * begun, the third not.
 */
export const PREVIEW_WORKOUT = {
  None: 'none',
  Empty: 'empty',
  First: 'first',
  Middle: 'middle',
  Last: 'last',
  Unfilled: 'unfilled',
  Several: 'several',
} as const;
export type PreviewWorkout = (typeof PREVIEW_WORKOUT)[keyof typeof PREVIEW_WORKOUT];

/** The selection of a preview: the one place values meet their keys. */
export const previewSelection = (
  theme: string,
  mode: string,
  sync: PreviewSync = PREVIEW_SYNC.Sent,
  workout: PreviewWorkout = PREVIEW_WORKOUT.None,
): PreviewSelection => ({
  [PREVIEW_QUERY.Theme]: theme,
  [PREVIEW_QUERY.Mode]: mode,
  [PREVIEW_QUERY.Sync]: sync,
  [PREVIEW_QUERY.Workout]: workout,
});

/** The query string that opens a preview in `selection`. */
export const previewSearch = (selection: PreviewSelection): string =>
  `?${new URLSearchParams(
    Object.values(PREVIEW_QUERY).map((key) => [key, selection[key]]),
  ).toString()}`;

/** The attribute of the page root that holds what the preview's store applies for `key`. */
export const previewStateAttribute = (key: PreviewQueryKey): string => `data-preview-${key}`;
