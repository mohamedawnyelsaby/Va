// src/lib/auth/session.ts
//
// Server-side session resolution for both transports.
//
// 1) The NextAuth session cookie (what every browser that keeps the cookie
//    uses). Unchanged behaviour: getServerSession() runs the jwt callback,
//    which re-reads the user, refuses a deactivated account and compares the
//    session-version fingerprint.
// 2) A signed bearer token from the Authorization header (src/lib/auth/
//    session-token.ts), for browsers that drop the third-party cookie because
//    the app runs in an iframe on another registrable domain.
//
// Both paths end in the same place: a user id that has been checked against
// the database. The bearer path applies exactly the same revocation rules as
// the cookie path - isActive, and the sessionVersion fingerprint, so a
// password change or reset kills an outstanding token just like a cookie.
//
// Use getSession() everywhere instead of getServerSession(authOptions) so a
// route cannot accidentally accept only one of the two transports.

import type { Session } from 'next-auth';
import { getServerSession } from 'next-auth';
import { headers } from 'next/headers';
import { NextResponse } from 'next/server';
import { authOptions } from '@/lib/auth/options';
import { prisma } from '@/lib/db';
import { sessionVersion } from '@/lib/auth/session-version';
import {
  readBearerToken,
  shouldRenewSessionToken,
  signSessionToken,
  verifySessionToken,
  type SessionTokenClaims,
} from '@/lib/auth/session-token';

export type SessionTransport = 'cookie' | 'bearer';

export interface ResolvedSession {
  session: Session;
  transport: SessionTransport;
  /** Present only for the bearer transport. */
  claims?: SessionTokenClaims;
}

function authSecret(): string {
  return process.env.NEXTAUTH_SECRET?.trim() ?? '';
}

/** The cookie session, or null. A revoked cookie is null; other failures throw. */
async function cookieSession(): Promise<Session | null> {
  try {
    const session = await getServerSession(authOptions);
    return session?.user?.id ? session : null;
  } catch (error) {
    // The jwt callback throws SESSION_REVOKED to revoke a session (deactivated
    // account, bumped session version). That is "signed out", not a failure -
    // and the same request may still carry a valid header session.
    if (error instanceof Error && error.message === 'SESSION_REVOKED') {return null;}
    // Anything else (database outage) keeps today's behaviour: the route's own
    // try/catch answers 500 instead of quietly looking like a signed-out user.
    throw error;
  }
}

/** Best effort, for the session endpoint: a broken cookie answer must not
 * stop the header answer. */
async function cookieSessionQuietly(): Promise<Session | null> {
  try {
    return await cookieSession();
  } catch {
    return null;
  }
}

async function requestHeader(name: string): Promise<string | null> {
  try {
    const store = await headers();
    return store.get(name);
  } catch {
    // Outside a request scope (scripts, unit tests): no header, no session.
    return null;
  }
}

/**
 * Issue a session token for a user row that was just authenticated.
 * `password` is only used to derive the session-version fingerprint; the hash
 * itself never leaves this function.
 */
export async function issueSessionTokenForUser(user: {
  id: string;
  role?: string | null;
  tier?: string | null;
  password?: string | null;
  sessionVersion?: number | null;
}): Promise<string | null> {
  const secret = authSecret();
  if (!secret) {return null;}
  return signSessionToken(
    {
      userId: user.id,
      role: user.role ?? 'user',
      tier: user.tier ?? 'free',
      sv: sessionVersion(user.password ?? null),
      sessionVersion: user.sessionVersion ?? 0,
    },
    secret
  );
}

/**
 * Turn verified claims into a session, applying the same database checks the
 * cookie path gets from the jwt callback.
 */
async function sessionFromClaims(claims: SessionTokenClaims): Promise<Session | null> {
  let user: {
    id: string;
    email: string;
    name: string | null;
    role: string;
    tier: string;
    isActive: boolean;
    password: string | null;
    sessionVersion: number | null;
  } | null = null;

  try {
    user = await prisma.user.findUnique({
      where: { id: claims.sub },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        tier: true,
        isActive: true,
        password: true,
        sessionVersion: true,
      },
    });
  } catch {
    // Fail closed: an unreadable database is not an authenticated user.
    return null;
  }

  if (!user || !user.isActive) {return null;}
  if (sessionVersion(user.password) !== claims.sv) {return null;}
  // "Sign out everywhere". A token minted before the claim existed counts as 0,
  // the column's default, so this refuses nobody on deploy. A row read that
  // FAILS never reaches this line (the catch above answers first): a database
  // error is not a version mismatch and must not sign anyone out.
  if ((claims.sessionVersion ?? 0) !== (user.sessionVersion ?? 0)) {return null;}

  // role / tier come from the database, never from the token, so a demotion
  // takes effect on the next request (same rule as guards.ts).
  return {
    user: {
      id: user.id,
      email: user.email,
      name: user.name ?? '',
      role: user.role,
      tier: user.tier,
    },
    expires: new Date(claims.exp * 1000).toISOString(),
  };
}

/** Resolve a bearer token to a session. Null for anything invalid or revoked. */
export async function resolveBearerSession(token: string): Promise<ResolvedSession | null> {
  const claims = await verifySessionToken(token, authSecret());
  if (!claims) {return null;}
  const session = await sessionFromClaims(claims);
  if (!session) {return null;}
  return { session, transport: 'bearer', claims };
}

/**
 * The one resolver: cookie first (unchanged for every browser that keeps it),
 * then the Authorization header.
 */
export async function resolveSession(): Promise<ResolvedSession | null> {
  const fromCookie = await cookieSession();
  if (fromCookie) {return { session: fromCookie, transport: 'cookie' };}

  const token = readBearerToken(await requestHeader('authorization'));
  if (!token) {return null;}
  return resolveBearerSession(token);
}

/** Session for route handlers, server components and guards. */
export async function getSession(): Promise<Session | null> {
  return (await resolveSession())?.session ?? null;
}

/**
 * Answer GET /api/auth/session for a bearer client, the endpoint
 * next-auth/react's useSession() polls.
 *
 * Returns null when the cookie already identifies the user, so a browser that
 * keeps its cookie gets NextAuth's own answer, untouched. Otherwise it returns
 * the session in the same shape NextAuth uses, plus `via: 'bearer'` so the
 * client knows the header (not a cookie) is carrying the session, and a
 * renewed token once the current one is past half its life.
 */
export async function bearerSessionResponse(
  token: string,
  nowMs: number = Date.now()
): Promise<NextResponse | null> {
  if (await cookieSessionQuietly()) {return null;}

  const resolved = await resolveBearerSession(token);
  if (!resolved) {return null;}

  const renewed = await renewSessionToken(resolved, nowMs);

  const headers: Record<string, string> = {
    'Cache-Control': 'no-store, no-cache, must-revalidate',
  };
  if (renewed) {headers['X-Session-Token'] = renewed;}

  return NextResponse.json(
    {
      user: resolved.session.user,
      expires: resolved.session.expires,
      via: 'bearer',
      ...(renewed ? { sessionToken: renewed } : {}),
    },
    { headers }
  );
}

/**
 * Sliding renewal: a live token past half its life is replaced by a fresh one,
 * so an active user is not signed out mid-session while an unused token still
 * expires. Renewal re-checks nothing new - the caller already validated the
 * session against the database a moment ago.
 */
export async function renewSessionToken(
  resolved: ResolvedSession,
  nowMs: number = Date.now()
): Promise<string | null> {
  const claims = resolved.claims;
  if (!claims || !shouldRenewSessionToken(claims, nowMs)) {return null;}
  const secret = authSecret();
  if (!secret) {return null;}
  return signSessionToken(
    {
      userId: claims.sub,
      role: resolved.session.user.role ?? claims.role,
      tier: resolved.session.user.tier ?? claims.tier,
      sv: claims.sv,
      // Carried forward, not recomputed: renewal is not a new sign-in, and a
      // renewed token that lost the number would be refused at the next request.
      sessionVersion: claims.sessionVersion ?? 0,
    },
    secret,
    nowMs
  );
}
