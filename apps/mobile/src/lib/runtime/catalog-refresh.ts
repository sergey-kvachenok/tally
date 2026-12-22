import type { LocalDb } from '../db/local-db';
import { readSyncMeta, SYNC_META_KEY } from '../db/sync-meta';
import { errorDetail } from '../errors/error-detail';
import { fetchCatalog } from '../sync/catalog-fetch';
import { createIncidentReporter } from '../sync/incident-reporter';
import { isFailure, type StopClass, SYNC_CLASS, SYNC_PHASE } from '../sync/outcome-class';
import type { ReportSyncError } from '../sync/report-sync-error';
import type { ServerCallDeps } from '../sync/server-call';

// When the catalog is fetched (decisions/offline.md, "The catalog on the phone"): once for a start and
// once for each return to the foreground, whether it works out or not. Nobody waits for it and the
// app store never hears of it: it is no part of what is sent.

export type CatalogRefresh = {
  /** The app started or came to the foreground: the next `run` fetches. */
  readonly ask: () => void;
  /** Fetches if asked since the last time and the phone has an account. Never rejects. */
  readonly run: () => Promise<void>;
};

type CatalogRefreshDeps = {
  readonly db: LocalDb;
  readonly call: Omit<ServerCallDeps, 'userId'>;
  readonly report: ReportSyncError;
  /** The stored catalog is another one now. */
  readonly onChanged: () => void;
};

export const createCatalogRefresh = (deps: CatalogRefreshDeps): CatalogRefresh => {
  const { db, call, report, onChanged } = deps;
  const incidents = createIncidentReporter(report);
  let isAsked = false;
  const failed = (cls: StopClass, detail: string): void => {
    // Without a network the phone keeps the catalog it has: nothing to report.
    if (!isFailure(cls) || cls === SYNC_CLASS.Network) return;
    incidents.failed(SYNC_PHASE.Catalog, null, cls, detail);
  };
  return {
    ask: () => {
      isAsked = true;
    },
    run: async () => {
      if (!isAsked) return;
      try {
        const userId = readSyncMeta(db, SYNC_META_KEY.UserId);
        if (userId === null) return;
        isAsked = false;
        const result = await fetchCatalog(db, { ...call, userId });
        if (!result.ok) {
          failed(result.cls, result.detail);
          return;
        }
        if (result.isChanged) onChanged();
        incidents.ended(SYNC_PHASE.Catalog);
      } catch (error) {
        failed(SYNC_CLASS.LocalFailure, errorDetail(error));
      }
    },
  };
};
