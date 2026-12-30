// ============================================
// PI NETWORK AUTHENTICATION VERIFICATION
// Enterprise-Grade Server-Side Token Validation
// ============================================
// Path: src/app/api/auth/pi/verify/route.ts
// Author: Elite Backend Architecture Team
// ============================================

import { NextRequest, NextResponse } from 'next/server';
import { verifyPiUser } from '@/lib/pi-network/platform-api';
import { piVerificationFailure, PiSignInError } from '@/lib/pi-network/sign-in-failure';
import { prisma, TX_MAX_WAIT_MS, TX_TIMEOUT_MS } from '@/lib/db';
import crypto from 'crypto';
import { Prisma } from '@prisma/client';
import { captureException, captureMessage } from '@/lib/monitoring/sentry';

// ============================================
// CONFIGURATION & CONSTANTS
// ============================================

import { logger } from '@/lib/logger';
import { hashId, safeError } from '@/lib/log-redact';
import { checkRateLimit, getClientId } from '@/lib/rate-limit';
import { issueSessionTokenForUser } from '@/lib/auth/session';

import {
  getVerifiedToken,
  rememberVerifiedToken,
} from '@/lib/pi-network/verified-token-cache';

/**
 * The session token for an already-verified Pi user, or null.
 *
 * Pi verification and the NextAuth session are separate steps: verification
 * proves who the user is, and the session cookie is what carries that across
 * requests. In an iframe on another registrable domain that cookie is a
 * third-party cookie, which browsers may refuse to keep - the verification
 * then succeeds and the user still has no session. The signed token returned
 * in the body is the same session in a place cookie blocking cannot reach; the
 * client sends it back as an Authorization header (src/lib/auth/session.ts).
 *
 * Issued only for an active account, and it carries the session-version
 * fingerprint, so a password change or reset revokes it exactly like a cookie.
 */
async function sessionTokenForPiUid(piUid: string): Promise<string | null> {
  try {
    const user = await prisma.user.findUnique({
      where: { piWalletId: piUid },
      select: { id: true, role: true, tier: true, password: true, isActive: true, sessionVersion: true },
    });
    if (!user || !user.isActive) {return null;}
    return await issueSessionTokenForUser(user);
  } catch (e) {
    // The cookie session still works for most users; a token that cannot be
    // issued must not fail the verification itself.
    logger.error('[pi/verify] session token issuance failed:', e instanceof Error ? e.message : e);
    return null;
  }
}

// ============================================
// SECURITY UTILITIES
// ============================================

// ============================================
// MAIN VERIFICATION HANDLER
// ============================================

// Pi's /v2/me can take up to ~17 s in the worst case (8 s timeout + 1 retry);
// don't let the platform default cut the function off first.
export const maxDuration = 30;

export async function POST(request: NextRequest) {
  const limited = await checkRateLimit(request, 'piVerify');
  if (limited) {return limited;}

  const requestId = crypto.randomUUID();
  const startTime = Date.now();
  const clientIp = getClientId(request);

  try {
    logger.log(`[${requestId}] 🔐 Pi verification request from ${hashId(clientIp)}`);

    // Parse and validate request body
    const body = await request.json().catch(() => null);
    const { accessToken, uid } = body ?? {};

    // Input validation
    if (!accessToken || typeof accessToken !== 'string') {
      logger.warn(`[${requestId}] ⚠️ Missing or invalid accessToken`);
      return NextResponse.json(
        { error: 'Invalid access token format', code: 'PiVerifyFailed' },
        { status: 400 }
      );
    }

    if (!uid || typeof uid !== 'string') {
      logger.warn(`[${requestId}] ⚠️ Missing or invalid uid`);
      return NextResponse.json(
        { error: 'Invalid user identifier format', code: 'PiVerifyFailed' },
        { status: 400 }
      );
    }

    // Check token cache for performance optimization
    const cached = getVerifiedToken(accessToken, uid);
    if (cached) {
      logger.log(`[${requestId}] ⚡ Cache hit for ${hashId(uid)}`);
      const sessionToken = await sessionTokenForPiUid(cached.uid);
      return NextResponse.json(
        {
          verified: true,
          cached: true,
          user: {
            uid: cached.uid,
            username: cached.username,
          },
          requestId,
          ...(sessionToken ? { sessionToken } : {}),
        },
        {
          status: 200,
          headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' },
        }
      );
    }

    // Verify with Pi Platform API
    logger.log(`[${requestId}] 🌐 Verifying with Pi Platform...`);
    const piUser = await verifyPiUser(accessToken).catch((error) => {
      const code = piVerificationFailure(error);
      if (code === 'PiServerError') {throw error;}
      throw new PiSignInError(code);
    });

    // Critical security check: UID must match
    if (piUser.uid !== uid) {
      logger.error(`[${requestId}] 🚨 SECURITY ALERT: UID mismatch! Expected: ${hashId(uid)}, Got: ${hashId(piUser.uid)}`);
      captureMessage(
        `SECURITY ALERT: Pi UID mismatch - requestId=${requestId}, expected=${hashId(uid)}, received=${hashId(piUser.uid)}`,
        'error'
      );
      
      // Log security incident
      await prisma.securityLog.create({
        data: {
          action: 'pi_verification_uid_mismatch',
          success: false,
          failureReason: `UID mismatch - Expected: ${uid}, Got: ${piUser.uid}`,
          ipAddress: clientIp,
          userAgent: request.headers.get('user-agent') || 'unknown',
          metadata: {
            requestId,
            expectedUid: uid,
            receivedUid: piUser.uid,
          },
        },
      });

      return NextResponse.json(
        { error: 'User verification failed. Security incident logged.', code: 'PiVerifyFailed' },
        { status: 403 }
      );
    }

    logger.log(`[${requestId}] ✅ Pi Platform verification successful`);

    // A deactivated account must not be touched or logged as a success.
    const existing = await prisma.user.findUnique({
      where: { piWalletId: piUser.uid },
      select: { isActive: true },
    });
    if (existing && existing.isActive === false) {
      logger.warn(`[${requestId}] ⛔ Verification refused: account is inactive`);
      return NextResponse.json({ error: 'Account is not active', code: 'AccountInactive' }, { status: 403 });
    }

    // Database transaction for atomic user creation/update
    const user = await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      // Upsert user with optimistic locking
      const updatedUser = await tx.user.upsert({
        where: { piWalletId: piUser.uid },
        update: {
          piUsername: piUser.username,
          updatedAt: new Date(),
        },
        create: {
          email: `${piUser.uid}@pi.network`,
          piWalletId: piUser.uid,
          piUsername: piUser.username,
          name: piUser.username,
          emailVerified: new Date(),
        },
      });

      // Create audit log
      await tx.auditLog.create({
        data: {
          userId: updatedUser.id,
          action: 'pi_user_verified',
          entityType: 'user',
          entityId: updatedUser.id,
          changes: JSON.stringify({
            username: piUser.username,
            uid: piUser.uid,
            verifiedAt: new Date().toISOString(),
          }),
          ipAddress: clientIp,
          userAgent: request.headers.get('user-agent') || 'unknown',
        },
      });

      // Create security log for successful verification
      await tx.securityLog.create({
        data: {
          userId: updatedUser.id,
          action: 'pi_verification_success',
          success: true,
          ipAddress: clientIp,
          userAgent: request.headers.get('user-agent') || 'unknown',
          metadata: {
            requestId,
            username: piUser.username,
            verificationTime: Date.now() - startTime,
          },
        },
      });

      return updatedUser;
    }, { maxWait: TX_MAX_WAIT_MS, timeout: TX_TIMEOUT_MS });

    // Cache the verified token
    rememberVerifiedToken(accessToken, piUser.uid, piUser.username);

    const duration = Date.now() - startTime;
    logger.log(`[${requestId}] 🎉 Verification completed in ${duration}ms`);

    // The upsert above returned the whole row, so role / tier / password are
    // already here; no second read is needed.
    // A token that cannot be issued must never fail a verification that
    // succeeded: the cookie session does not depend on it.
    const sessionToken = await issueSessionTokenForUser(user).catch((e: unknown) => {
      logger.error('[pi/verify] session token issuance failed:', e instanceof Error ? e.message : e);
      return null;
    });

    return NextResponse.json(
      {
        verified: true,
        cached: false,
        user: {
          uid: piUser.uid,
          username: piUser.username,
          id: user.id,
        },
        requestId,
        ...(sessionToken ? { sessionToken } : {}),
        performance: {
          verificationTime: duration,
          cached: false,
        },
      },
      {
        status: 200,
        headers: {
          'X-Request-ID': requestId,
          'X-Verification-Time': duration.toString(),
          'Cache-Control': 'no-store, no-cache, must-revalidate',
        },
      }
    );

  } catch (error) {
    const duration = Date.now() - startTime;
    logger.error(`[${requestId}] ❌ Verification failed after ${duration}ms:`, safeError(error));
    // A token Pi rejected (401) or Pi being down (503) are expected outcomes,
    // not application bugs: don't page Sentry for them.
    const code = error instanceof PiSignInError ? error.code : 'PiServerError';
    const isExpectedFailure = code === 'PiVerifyFailed' || code === 'PiServiceUnavailable';
    if (!isExpectedFailure) {
      captureException(error instanceof Error ? error : new Error(String(error)), { requestId });
    }

    // Log error to security log
    try {
      await prisma.securityLog.create({
        data: {
          action: 'pi_verification_error',
          success: false,
          failureReason: error instanceof Error ? error.message : 'Unknown error',
          ipAddress: clientIp,
          userAgent: request.headers.get('user-agent') || 'unknown',
          metadata: {
            requestId,
            errorDetails: error instanceof Error ? error.stack : 'No stack trace',
          },
        },
      });
    } catch (logError) {
      logger.error(`[${requestId}] ❌ Failed to log error:`, safeError(logError));
    }

    if (code === 'PiVerifyFailed') {
      return NextResponse.json({ error: 'Invalid Pi Network access token', code, requestId }, { status: 401 });
    }
    if (code === 'PiServiceUnavailable') {
      return NextResponse.json({ error: 'Pi Network service temporarily unavailable', code, requestId }, { status: 503 });
    }
    return NextResponse.json(
      { error: 'Verification failed. Please try again.', code: 'PiServerError', requestId },
      { status: 500 }
    );
  }
}

// ============================================
// HEALTH CHECK ENDPOINT
// ============================================

export async function GET() {
  // Intentionally minimal: no cache size / TTL / backend details.
  return NextResponse.json({ service: 'Pi Verification', status: 'healthy' });
}

