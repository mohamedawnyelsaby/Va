// src/app/api/auth/[...nextauth]/route.ts
//
// NextAuth endpoint. Pi Network is the only sign-in provider (see
// src/lib/auth/options.ts), so there is no password-guessing surface here and
// nothing to rate-limit specially: unknown providers such as
// /api/auth/callback/credentials or /api/auth/signin/google are not registered
// and NextAuth rejects them.
//
// ONE EXCEPTION: GET /api/auth/session for a client carrying an Authorization
// bearer token. next-auth/react's useSession() polls this endpoint, and in a
// browser that refuses the third-party session cookie the cookie answer is
// always "signed out". The header answer is the same session (see
// src/lib/auth/session.ts). Everything else - including this same endpoint for
// a request with no bearer token, or with a valid cookie - goes straight to
// NextAuth untouched.

import NextAuth from 'next-auth';
import type { NextRequest } from 'next/server';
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
  return handler(request, context);
}
