import { describe, expect, it } from 'vitest';

import { reportRuntimeStart } from './report-runtime-start';

describe('reportRuntimeStart', () => {
  it('reports a failed start once and a started runtime never', () => {
    const reported: string[] = [];
    const report = (kind: string, detail: string) => reported.push(`${kind}: ${detail}`);
    reportRuntimeStart({ ok: false, detail: 'no table' }, report);
    reportRuntimeStart({ ok: true, stop: () => undefined }, report);
    expect(reported).toEqual(['runtime: did not start: no table']);
  });
});
