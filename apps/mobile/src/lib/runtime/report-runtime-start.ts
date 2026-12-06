import { type ReportSyncError, SYNC_ERROR_KIND } from '../sync/report-sync-error';
import type { RuntimeResult } from './start-runtime';

/** Loud degradation: without a runtime every dispatch answers not_ready, so say why. */
export const reportRuntimeStart = (result: RuntimeResult, report: ReportSyncError): void => {
  if (!result.ok) report(SYNC_ERROR_KIND.Runtime, `did not start: ${result.detail}`);
};
