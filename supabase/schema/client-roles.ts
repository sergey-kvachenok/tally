// The roles a Supabase project gives its clients: the stand-ins of the replayed database create
// them, the tests act as them, and the generated functions take every right from them.

export const CLIENT_ROLE = { Anon: 'anon', Authenticated: 'authenticated' } as const;
export type ClientRole = (typeof CLIENT_ROLE)[keyof typeof CLIENT_ROLE];
export const CLIENT_ROLES: readonly ClientRole[] = Object.values(CLIENT_ROLE);
