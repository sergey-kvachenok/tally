// The paging every pull select shares: rows strictly after the bookmark, at most the server
// time read when the pull started, ordered by (clock, key), pageSize rows per request
// (PULL_PAGE_SIZE in the app).

export type SelectResult =
  | { readonly ok: true; readonly rows: readonly Readonly<Record<string, unknown>>[] }
  | { readonly ok: false; readonly detail: string };

/** One page: clock > after (any when null) and <= until; rows [from, to] of that order. */
export type PageWindow = {
  readonly after: string | null;
  readonly until: string;
  readonly from: number;
  readonly to: number;
};

export type SelectPage = (window: PageWindow) => Promise<SelectResult>;

/** Every page until a short one; the first failure stops it. */
export const readAllPages = async (
  select: SelectPage,
  after: string | null,
  until: string,
  pageSize: number,
): Promise<SelectResult> => {
  const rows: Readonly<Record<string, unknown>>[] = [];
  for (let from = 0; ; from += pageSize) {
    const page = await select({ after, until, from, to: from + pageSize - 1 });
    if (!page.ok) return page;
    rows.push(...page.rows);
    if (page.rows.length < pageSize) return { ok: true, rows };
  }
};
