import { type FailureClass, reportingOf, type SyncPhase } from './outcome-class';
import type { ReportSyncError } from './report-sync-error';

// Loud, but once (decisions/offline.md, "Loud degradation"): an incident is a phase, the command
// at the head of the queue when it is that command's failure, and the kind its class is reported
// as. It is reported once, after as many failures in a row as the class's policy says
// (reportingOf). An incident ends when its condition ends: the phase succeeds (ended), or another
// incident starts. Its state is the process run's.

type Incident = { key: string; failures: number; reported: boolean };

export type IncidentReporter = {
  /** One failure of `phase` (at `head`, if the queue has one) classed `cls`. */
  readonly failed: (
    phase: SyncPhase,
    head: string | null,
    cls: FailureClass,
    detail: string,
  ) => void;
  /** The phase succeeded: the incident it had, if any, is over. */
  readonly ended: (phase: SyncPhase) => void;
};

export const createIncidentReporter = (report: ReportSyncError): IncidentReporter => {
  const open = new Map<SyncPhase, Incident>();
  return {
    failed: (phase, head, cls, detail) => {
      const { kind, after } = reportingOf(cls, head);
      const key = `${head ?? '-'}:${kind}`;
      const current = open.get(phase);
      const incident = current?.key === key ? current : { key, failures: 0, reported: false };
      open.set(phase, incident);
      incident.failures += 1;
      if (!incident.reported && incident.failures >= after) {
        incident.reported = true;
        report(kind, `${phase}${head === null ? '' : ` ${head}`}: ${detail}`);
      }
    },
    ended: (phase) => {
      open.delete(phase);
    },
  };
};
