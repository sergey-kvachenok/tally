// The preview URL's query and the page state that answers it (decisions/platform.md). No
// imports: scripts/screenshots.mjs reads this file directly, so it builds its URLs and checks
// its pages with the same keys the preview parses and writes.

/** Query keys of a preview URL: the theme and the mode the preview opens in. */
export const PREVIEW_QUERY = { Theme: 'theme', Mode: 'mode' } as const;
type PreviewQueryKey = (typeof PREVIEW_QUERY)[keyof typeof PREVIEW_QUERY];

/** A preview's selection as the URL carries it: one value per query key. */
type PreviewSelection = Readonly<Record<PreviewQueryKey, string>>;

/** The selection of a preview in `theme` and `mode`: the one place values meet their keys. */
export const previewSelection = (theme: string, mode: string): PreviewSelection => ({
  [PREVIEW_QUERY.Theme]: theme,
  [PREVIEW_QUERY.Mode]: mode,
});

/** The query string that opens a preview in `selection`. */
export const previewSearch = (selection: PreviewSelection): string =>
  `?${new URLSearchParams(
    Object.values(PREVIEW_QUERY).map((key) => [key, selection[key]]),
  ).toString()}`;

/** The attribute of the page root that holds what the preview's store applies for `key`. */
export const previewStateAttribute = (key: PreviewQueryKey): string => `data-preview-${key}`;
