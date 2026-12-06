// Keyset paging every pull select shares: rows ordered by (clock, key) strictly after the
// cursor and with clock strictly before the pull bound (sync_pull_bound), pageSize rows per
// request (PULL_PAGE_SIZE in the app). The next page starts after the last row read, so a
// row that changes between two requests never shifts another row out of the window.

export type SelectResult =
  | { readonly ok: true; readonly rows: readonly Readonly<Record<string, unknown>>[] }
  | { readonly ok: false; readonly detail: string };

/** A position in (clock, key) order: the last row read. */
export type PullCursor = { readonly at: string; readonly key: string };

/** One page: (clock, key) > after (any when null), clock < before, at most `limit` rows. */
export type PageWindow = {
  readonly after: PullCursor | null;
  readonly before: string;
  readonly limit: number;
};

export type SelectPage = (window: PageWindow) => Promise<SelectResult>;

/** The cursor of a row of the scope; null when the row lacks its clock or key. */
export type CursorOf = (row: Readonly<Record<string, unknown>>) => PullCursor | null;

/** Builds CursorOf for a scope's clock and key columns. */
export const cursorFrom =
  (clock: string, key: string): CursorOf =>
  (row) => {
    const at = row[clock];
    const id = row[key];
    return typeof at === 'string' && typeof id === 'string' ? { at, key: id } : null;
  };

export type PagesResult =
  | { readonly ok: true; readonly rows: readonly Readonly<Record<string, unknown>>[] }
  | { readonly ok: false; readonly detail: string };

/** Every page until a short one; the first failure stops it. */
export const readAllPages = async (
  select: SelectPage,
  window: { readonly after: PullCursor | null; readonly before: string; readonly limit: number },
  cursorOf: CursorOf,
): Promise<PagesResult> => {
  const rows: Readonly<Record<string, unknown>>[] = [];
  let after = window.after;
  for (;;) {
    const page = await select({ ...window, after });
    if (!page.ok) return page;
    rows.push(...page.rows);
    const last = page.rows.at(-1);
    if (page.rows.length < window.limit || last === undefined) return { ok: true, rows };
    after = cursorOf(last);
    if (after === null) return { ok: false, detail: 'a pulled row has no clock or key' };
  }
};
