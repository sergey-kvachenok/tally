import { spawn } from 'node:child_process';

import { z } from 'zod';

import { supabaseCliVersion } from '../schema/project-config';
import { CheckError } from './check-error';

// SQL as `postgres` on the project the live check runs against, through `supabase db query` of the
// CLI version the deploy workflow pins: on a hosted project it needs the access token only, no
// password. One statement per call (a local stack takes no more). The CLI's own text names the
// project, so of a failed call only the label, the exit status and the SQLSTATE are told.

export const SQL_CALL_TIMEOUT_MS = 60_000;

const rowsSchema = z.array(z.record(z.string(), z.unknown()));
export type SqlRow = z.infer<typeof rowsSchema>[number];

export type ProjectSql = {
  /** Runs a statement; what it answers is not read. */
  readonly run: (label: string, sql: string) => Promise<void>;
  /** The rows of a query. */
  readonly query: (label: string, sql: string) => Promise<readonly SqlRow[]>;
};

type Ended = { readonly status: number | null; readonly stdout: string; readonly stderr: string };

const cli = (args: readonly string[]): Promise<Ended> =>
  new Promise((resolve, reject) => {
    // A process group of its own: a Ctrl-C at the terminal must not stop the cleaning up.
    const child = spawn('npx', ['--yes', `supabase@${supabaseCliVersion()}`, ...args], {
      detached: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const out: string[] = [];
    const err: string[] = [];
    child.stdout.setEncoding('utf8').on('data', (text: string) => out.push(text));
    child.stderr.setEncoding('utf8').on('data', (text: string) => err.push(text));
    const timer = setTimeout(() => {
      if (child.pid !== undefined) process.kill(-child.pid);
    }, SQL_CALL_TIMEOUT_MS);
    child.on('error', () => {
      clearTimeout(timer);
      reject(new CheckError('npx did not run'));
    });
    child.on('close', (status) => {
      clearTimeout(timer);
      resolve({ status, stdout: out.join(''), stderr: err.join('') });
    });
  });

/** SQL on the hosted project of `projectRef`, or on the local stack of the working directory. */
export const projectSql = (projectRef: string | null): ProjectSql => {
  const target = projectRef === null ? [] : [`--remote=${projectRef}`];
  const call = async (label: string, sql: string): Promise<string> => {
    const options = ['--yes', '--agent', 'no', '--output', 'json'];
    const ended = await cli(['db', 'query', sql, ...target, ...options]);
    if (ended.status === 0) return ended.stdout;
    const state = /ERROR:\s+([0-9A-Z]{5}):/.exec(ended.stderr)?.[1] ?? 'none shown';
    throw new CheckError(`SQL "${label}" failed (exit ${String(ended.status)}, SQLSTATE ${state})`);
  };
  return {
    run: async (label, sql) => {
      await call(label, sql);
    },
    query: async (label, sql) => {
      const text = await call(label, sql);
      let answer: unknown = null;
      try {
        answer = JSON.parse(text);
      } catch {
        // Not JSON: refused below with the rest of the unreadable answers.
      }
      const rows = rowsSchema.safeParse(answer);
      if (!rows.success) throw new CheckError(`SQL "${label}" answered no rows the check can read`);
      return rows.data;
    },
  };
};
