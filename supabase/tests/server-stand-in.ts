import {
  isSignUp,
  jsonResponse,
  persistedSession,
} from '../../apps/mobile/src/lib/sync/testing/controlled-server';
import { testUuid } from '@tally/shared/testing';

import type { SchemaDb } from './harness';
import { postgrestStandIn, type PostgrestStandIn } from './postgrest-stand-in';

// A test-only stand-in of the whole hosted project for the phone's real client: the auth server's
// anonymous sign-up, which adds a user to the replayed database and answers with its session, and the
// Data API (postgrest-stand-in.ts) for everything else. It keeps the text of every request, so a test
// can say what never left the phone.

/** The users of the sign-ups count up from here. */
const FIRST_USER = 600;

export type ServerStandIn = PostgrestStandIn & {
  /** Every request as text (address, headers, body), those without a network included. */
  readonly requests: readonly string[];
  /** The users signed up so far, in order. */
  readonly signedUp: readonly string[];
  /** Without a network every request fails before it reaches the server. */
  readonly setOnline: (isOnline: boolean) => void;
  /** The next sign-up makes its user, then its answer is lost (the fetch fails). */
  readonly loseNextSignUp: () => void;
};

export const serverStandIn = (db: SchemaDb): ServerStandIn => {
  const dataApi = postgrestStandIn(db);
  const requests: string[] = [];
  const signedUp: string[] = [];
  let online = true;
  let lose = false;
  const signUp = async (): Promise<Response> => {
    const userId = testUuid(FIRST_USER + signedUp.length);
    await db.admin('insert into auth.users (id) values ($1)', [userId]);
    signedUp.push(userId);
    if (lose) {
      lose = false;
      throw new TypeError('the answer of the sign-up was lost on the way back');
    }
    return jsonResponse(200, persistedSession(userId));
  };
  const fetchImpl: typeof fetch = async (input, init) => {
    const url = input instanceof Request ? input.url : String(input);
    const headers = [...new Headers(init?.headers)];
    requests.push(JSON.stringify([url, headers, init?.body]));
    if (!online) throw new TypeError('no network');
    return isSignUp(input) ? signUp() : dataApi.fetch(input, init);
  };
  return {
    ...dataApi,
    fetch: fetchImpl,
    requests,
    signedUp,
    setOnline: (isOnline) => {
      online = isOnline;
    },
    loseNextSignUp: () => {
      lose = true;
    },
  };
};
