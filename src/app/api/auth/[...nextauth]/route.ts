// src/app/api/auth/[...nextauth]/route.ts
//
// NextAuth endpoint. Pi Network is the only sign-in provider (see
// src/lib/auth/options.ts). There is no password to guess, but every sign-in
// attempt calls Pi's API with this app's key, so callbacks are rate limited.
//
// ONE EXCEPTION: GET /api/auth/session for a client carrying an Authorization
// bearer token. next-auth/react's useSession() polls this endpoint, and in a
// browser that refuses the third-party session cookie the cookie answer is
// always "signed out". The header answer is the same session (see
// src/lib/auth/session.ts). Everything else - including this same endpoint for
// a request with no bearer token, or with a valid cookie - goes straight to
// NextAuth untouched.

import NextAuth from 'next-auth';
import { NextResponse, type NextRequest } from 'next/server';
import { checkRateLimit } from '@/lib/rate-limit';
import { authOptions } from '@/lib/auth/options';
import { readBearerToken } from '@/lib/auth/session-token';
import { bearerSessionResponse } from '@/lib/auth/session';

// Pi's /v2/me can take up to ~17 s in the worst case (8 s timeout + 1 retry);
// don't let the platform default cut the function off first.
export const maxDuration = 30;

const handler = NextAuth(authOptions);

type RouteContext = { params: Promise<{ nextauth: string[] }> };

export async function GET(request: NextRequest, context: RouteContext) {
  const params = await context.params;
  const path = `/${(params?.nextauth ?? []).join('/')}`;

  if (path === '/session') {
    const token = readBearerToken(request.headers.get('authorization'));
    if (token) {
      // Null when the cookie already answers, or when the token is not valid:
      // then NextAuth's own handler gives the normal answer.
      const response = await bearerSessionResponse(token);
      if (response) {return response;}
    }
  }

  return handler(request, context);
}

export async function POST(request: NextRequest, context: RouteContext) {
  const { nextauth } = await context.params;
  // Only sign-in attempts: sign-out and session updates stay unlimited.
  if (nextauth?.[0] === 'callback') {
    const limited = await checkRateLimit(request, 'piVerify');
    if (limited) {
      // next-auth's signIn() reads `url` from the reply, whatever the status.
      const url = new URL('/api/auth/error?error=RateLimited', request.url).toString();
      return NextResponse.json({ url }, { status: 429, headers: limited.headers });
    }
  }
  return handler(request, context);
}
