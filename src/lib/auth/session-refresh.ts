// src/lib/auth/session-refresh.ts
//
// Ask next-auth/react's SessionProvider to read the session from the server
// again.
//
// WHY THIS EXISTS. SessionProvider fetches /api/auth/session once, when it
// mounts, and keeps that answer for as long as it stays mounted
// (node_modules/next-auth/react/index.js: the effect that calls
// __NEXTAUTH._getSession on mount, and the useMemo that builds `status` from
// it). In a browser that refuses the third-party session cookie the page has
// already mounted with no session when the sign-in finishes: the session
// arrives afterwards, in the header token that src/lib/auth/session-token-client.ts
// keeps for this tab. So the provider is left holding "signed out", and every
// page that gates on useSession - the dashboard first of all - renders its
// signed-out state even though /api/auth/session now answers with the account.
// That is the "goes in and comes out" report.
//
// next-auth v4 has no call that refreshes the provider of the tab it is called
// from:
//  - update() returns before doing anything when its own session is null
//    (react/index.js, `if (loading || !session) return`), which is exactly the
//    state that has to be replaced;
//  - getSession() broadcasts over localStorage (client/_utils.js
//    BroadcastChannel), and a storage event is never delivered to the document
//    that wrote it, so it only reaches other tabs.
// What is left is a new mount, which is what this event asks Providers to do: a
// fresh SessionProvider fetches again, and that fetch carries the token (the
// fetch wrapper in session-token-client.ts attaches it), so it comes back
// authenticated.

export const SESSION_REFRESH_EVENT = 'va:session-refresh';

/** Ask the mounted SessionProvider to re-read the session from the server. */
export function refreshSessionState(): void {
  if (typeof window === 'undefined') {return;}
  window.dispatchEvent(new Event(SESSION_REFRESH_EVENT));
}
