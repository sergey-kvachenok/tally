import { CATALOG_TABLE, isTableName } from '@tally/shared/model';

import { CLIENT_RPC } from '../../apps/mobile/src/lib/sync/client-rpc.generated';
import {
  errorResponse,
  jsonResponse,
  rowsResponse,
  tableOf,
  rpcNameOf,
  TEST_ANON_KEY,
} from '../../apps/mobile/src/lib/sync/testing/controlled-server';
import { SERVER_SCHEMA } from '../schema/server-schema';
import { type Caller, CLIENT_ROLE, type SchemaDb, sqlStateOf } from './harness';
import { callerOf } from './write-path';

// A test-only stand-in of the Data API for the phone's real client: a fetch that takes an RPC
// request as PostgREST receives it and runs the named function on the replayed database as the
// caller its bearer token names (the token is the user id; the anon key calls as `anon`). It
// forwards the named arguments as they came and refuses, never repairs, a request that is not a
// POST to the exact path of a function the generated client module names, with its arguments. A
// read is answered in the phone's two forms only: every column of the rows whose one named column
// is in a list, as the caller sees them, with their exact count; of the catalog, the rows whose
// column is above a number, each with the rows of the tables that refer to it by a foreign key,
// which is how PostgREST finds them. It does not reproduce PostgREST's mapping of an error to an
// HTTP status: an error answers 400 with its SQLSTATE, and no test of the phone relies on that
// status.

const BEARER = 'Bearer ';
const GET = 'GET';
const POST = 'POST';
const NOT_FOUND = 404;
const METHOD_NOT_ALLOWED = 405;
const BAD_REQUEST = 400;

type Rpc = (typeof CLIENT_RPC)[keyof typeof CLIENT_RPC];

type StandInCall = {
  readonly rpc: string;
  readonly args: Readonly<Record<string, unknown>>;
};

/** A call with what the database answered, whether or not the answer reached the phone. */
type AnsweredCall = StandInCall & { readonly answer: unknown };

export type PostgrestStandIn = {
  readonly fetch: typeof fetch;
  /** Every call that reached the database, in order. */
  readonly calls: AnsweredCall[];
  /** The next call commits, then its answer is lost (the fetch fails). */
  readonly loseNextAnswer: () => void;
  /** Rewrites the arguments of the calls to come before they reach the database. */
  readonly rewrite: (edit: ((call: StandInCall) => StandInCall) | null) => void;
  /** Runs after each call committed, before its answer is given. */
  readonly afterEach: (hook: ((call: StandInCall) => Promise<void>) | null) => void;
};

const rpcNamed = (name: string | null): Rpc | undefined =>
  Object.values(CLIENT_RPC).find((rpc) => rpc.name === name);

const callerOfBearer = (authorization: string | null): Caller => {
  const token =
    authorization?.startsWith(BEARER) === true ? authorization.slice(BEARER.length) : '';
  return token === '' || token === TEST_ANON_KEY
    ? { role: CLIENT_ROLE.Anon, userId: null }
    : callerOf(token);
};

/** A JSON value as a query parameter: objects and arrays as JSON text, the rest as they are. */
const paramOf = (value: unknown): unknown =>
  value !== null && typeof value === 'object' ? JSON.stringify(value) : value;

/** «column=in.(a,b)» of a read's query. */
const IN_FILTER = /^in\.\((.+)\)$/;

/** What a read asks for, or null for one that is not in the phone's form. */
const readAsked = (table: string, url: URL, init: RequestInit | undefined) => {
  const { select, ...filters } = Object.fromEntries(url.searchParams);
  const [filter, ...more] = Object.entries(filters);
  const ids = IN_FILTER.exec(filter?.[1] ?? '')?.[1]?.split(',');
  const isCounted = new Headers(init?.headers).get('Prefer') === 'count=exact';
  if (!isTableName(table) || init?.method !== GET || !isCounted) return null;
  if (select !== '*' || filter === undefined || ids === undefined || more.length > 0) return null;
  return { column: filter[0], ids };
};

/** «*,child(*),child(*)» of a read that takes along the rows that refer to each. */
const WITH_CHILDREN = /^\*((?:,\w+\(\*\))+)$/;
/** «column=gt.n» of a read's query. */
const ABOVE_FILTER = /^gt\.(\d+)$/;

/** The SQL of the one read of the catalog the phone makes, or null for any other. */
const catalogRead = async (
  db: SchemaDb,
  table: string,
  url: URL,
  init: RequestInit | undefined,
): Promise<{ readonly sql: string; readonly above: string } | null> => {
  const { select, ...filters } = Object.fromEntries(url.searchParams);
  const [filter, ...more] = Object.entries(filters);
  const above = ABOVE_FILTER.exec(filter?.[1] ?? '')?.[1];
  const children = WITH_CHILDREN.exec(select ?? '')?.[1]?.match(/\w+/g);
  const isCounted = new Headers(init?.headers).get('Prefer') === 'count=exact';
  if (table !== CATALOG_TABLE.Exercises || init?.method !== GET || !isCounted) return null;
  if (filter === undefined || above === undefined || !children || more.length > 0) return null;
  const embedded = await Promise.all(
    children.map(async (child) => {
      const [key] = await db.admin(
        `select a.attname as of, b.attname as to from pg_catalog.pg_constraint k
         join pg_catalog.pg_attribute a on a.attrelid = k.conrelid and a.attnum = k.conkey[1]
         join pg_catalog.pg_attribute b on b.attrelid = k.confrelid and b.attnum = k.confkey[1]
         where k.contype = 'f' and k.conrelid = pg_catalog.to_regclass($1)
           and k.confrelid = pg_catalog.to_regclass($2)`,
        [`${SERVER_SCHEMA}.${child}`, `${SERVER_SCHEMA}.${table}`],
      );
      if (key === undefined) throw new Error(`${child} does not refer to ${table}`);
      return `'${child}', (select coalesce(jsonb_agg(to_jsonb(c)), '[]'::jsonb)
        from ${SERVER_SCHEMA}.${child} c where c.${String(key.of)} = t.${String(key.to)})`;
    }),
  );
  return {
    sql: `select to_jsonb(t) || jsonb_build_object(${embedded.join(', ')}) as row
      from ${SERVER_SCHEMA}.${table} t where t.${filter[0]} > $1::int`,
    above,
  };
};

const answerRead = async (
  db: SchemaDb,
  table: string,
  url: URL,
  init: RequestInit | undefined,
): Promise<Response> => {
  const caller = callerOfBearer(new Headers(init?.headers).get('Authorization'));
  const asked = readAsked(table, url, init);
  try {
    const catalog = await catalogRead(db, table, url, init);
    if (catalog !== null) {
      const rows = await db.asClient(caller, catalog.sql, [catalog.above]);
      return rowsResponse(rows.map(({ row }) => row));
    }
    if (asked === null) return errorResponse(NOT_FOUND, 'PGRST205');
    // to_jsonb writes an instant with its offset, as PostgREST does.
    const rows = await db.asClient(
      caller,
      `select to_jsonb(t) as row from ${SERVER_SCHEMA}.${table} t
       where ${asked.column}::text = any($1::text[])`,
      [asked.ids],
    );
    return rowsResponse(rows.map(({ row }) => row));
  } catch (error) {
    return errorResponse(BAD_REQUEST, sqlStateOf(error));
  }
};

export const postgrestStandIn = (db: SchemaDb): PostgrestStandIn => {
  const calls: AnsweredCall[] = [];
  let lose = false;
  let edit: ((call: StandInCall) => StandInCall) | null = null;
  let after: ((call: StandInCall) => Promise<void>) | null = null;
  const fetchImpl: typeof fetch = async (input, init) => {
    const table = tableOf(input);
    if (table !== null) {
      const url = new URL(input instanceof Request ? input.url : String(input));
      return answerRead(db, table, url, init);
    }
    const rpc = rpcNamed(rpcNameOf(input));
    if (rpc === undefined) return errorResponse(NOT_FOUND, 'PGRST202');
    if (init?.method !== POST) return errorResponse(METHOD_NOT_ALLOWED, 'PGRST117');
    const names: readonly string[] = Object.values(rpc.args);
    const sent = JSON.parse(typeof init.body === 'string' ? init.body : 'null') as unknown;
    const sentKeys = sent !== null && typeof sent === 'object' ? Object.keys(sent).sort() : [];
    if (sentKeys.join() !== [...names].sort().join()) return errorResponse(BAD_REQUEST, 'PGRST202');
    const original = { rpc: rpc.name, args: sent as Record<string, unknown> };
    const call = edit === null ? original : edit(original);
    const placeholders = names.map((name, index) => `${name} => $${String(index + 1)}`);
    const sql = `select ${SERVER_SCHEMA}.${rpc.name}(${placeholders.join(', ')}) as answer`;
    let rows: Record<string, unknown>[];
    try {
      rows = await db.commitAs(
        callerOfBearer(new Headers(init.headers).get('Authorization')),
        sql,
        names.map((name) => paramOf(call.args[name])),
      );
    } catch (error) {
      return errorResponse(BAD_REQUEST, sqlStateOf(error));
    }
    const answer = rows[0]?.answer;
    calls.push({ ...call, answer });
    if (after !== null) await after(call);
    if (lose) {
      lose = false;
      throw new TypeError('the answer was lost on the way back');
    }
    return jsonResponse(200, answer);
  };
  return {
    fetch: fetchImpl,
    calls,
    loseNextAnswer: () => {
      lose = true;
    },
    rewrite: (next) => {
      edit = next;
    },
    afterEach: (hook) => {
      after = hook;
    },
  };
};
