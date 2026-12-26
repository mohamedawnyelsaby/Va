// src/app/api/auth/sign-out-everywhere/route.ts
//
// Ends every session this account holds, on every device: the NextAuth cookie
// and every bearer token (src/lib/auth/session-token.ts). One counter does it -
// User.sessionVersion. This route increments it, and both transports refuse a
// session whose number is older than the row (src/lib/auth/options.ts for the
// cookie, src/lib/auth/session.ts for the token).
//
// The device that presses the button ends its own session too: the settings
// page clears the stored token and signs the cookie out, and marks the device
// (src/lib/auth/sign-out-marker.ts) so an automatic resume cannot sign it
// straight back in during that visit.
//
// The path sits under /api/auth/, which the middleware treats as public, so
// the session check has to happen here - and it does, first.

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getSession } from '@/lib/auth/session';
import { checkRateLimit } from '@/lib/rate-limit';
import { logger } from '@/lib/logger';
import { safeError } from '@/lib/log-redact';

export async function POST(request: NextRequest) {
  try {
    const session = await getSession();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // A destructive action, limited per account rather than per IP: Pi Browser
    // users share mobile-carrier addresses, and one person pressing the button
    // must never use up a neighbour's allowance.
    const limited = await checkRateLimit(request, 'auth', `sign-out-everywhere:${session.user.id}`);
    if (limited) {return limited;}

    const user = await prisma.user.update({
      where: { id: session.user.id },
      data: { sessionVersion: { increment: 1 } },
      select: { sessionVersion: true },
    });

    // A version number, not personal data: safe to log and useful when someone
    // asks why a session ended.
    logger.log(`[auth] sign-out-everywhere: sessionVersion is now ${user.sessionVersion}`);

    return NextResponse.json(
      { sessionVersion: user.sessionVersion },
      { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
    );
  } catch (error) {
    console.error('Sign out everywhere error:', safeError(error));
    return NextResponse.json({ error: 'Failed to sign out everywhere' }, { status: 500 });
  }
}
