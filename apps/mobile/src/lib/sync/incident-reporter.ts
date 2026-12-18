import { STUCK_HEAD_REPORT_AFTER } from './constants';
import { CLASS_POLICY, type StopClass, type SyncPhase, SYNC_STOP } from './outcome-class';
import type { ReportSyncError } from './report-sync-error';

// Loud, but once (decisions/offline.md, "Loud degradation"): an incident is a phase, the command
// at the head of the queue when there is one, and a class. It is reported once, when it starts;
// a send of the queue head that is only to be tried again is reported once it failed
// STUCK_HEAD_REPORT_AFTER times in a row. An incident ends when its condition ends: the phase
// succeeds (end), or another incident starts. Its state is the process run's.

type Incident = { key: string; failures: number; reported: boolean };

export type IncidentReporter = {
  /** One failure of `phase` (at `head`, if the queue has one) classed `cls`. */
  readonly failed: (phase: SyncPhase, head: string | null, cls: StopClass, detail: string) => void;
  /** The phase succeeded: the incident it had, if any, is over. */
  readonly ended: (phase: SyncPhase) => void;
};

export const createIncidentReporter = (report: ReportSyncError): IncidentReporter => {
  const open = new Map<SyncPhase, Incident>();
  return {
    failed: (phase, head, cls, detail) => {
      const key = `${head ?? '-'}:${cls}`;
      const current = open.get(phase);
      const incident = current?.key === key ? current : { key, failures: 0, reported: false };
      open.set(phase, incident);
      incident.failures += 1;
      const policy = CLASS_POLICY[cls];
      const threshold =
        head !== null && policy.stop === SYNC_STOP.Backoff ? STUCK_HEAD_REPORT_AFTER : 1;
      if (!incident.reported && incident.failures >= threshold) {
        incident.reported = true;
        report(policy.report, `${phase}${head === null ? '' : ` ${head}`}: ${detail}`);
      }
    },
    ended: (phase) => {
      open.delete(phase);
    },
  };
};
