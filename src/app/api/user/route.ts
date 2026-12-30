// src/app/api/user/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { safeError } from '@/lib/log-redact';
import { prisma } from '@/lib/db';
import { getSession } from '@/lib/auth/session';
import { SESSION_TOKEN_TTL_SECONDS } from '@/lib/auth/session-token';
import { redactChanges, redactJsonValue } from '@/lib/privacy/pi-identity-redaction';
import { z } from 'zod';
import { SUPPORTED_LOCALES, type SupportedLocale } from '@/lib/i18n/locales';

// Must stay in sync with images.remotePatterns in next.config.mjs: next/image
// throws at render time for any other host.
const ALLOWED_IMAGE_HOSTS = new Set([
  'images.unsplash.com',
  'cf.bstatic.com',
  'res.cloudinary.com',
  'lh3.googleusercontent.com',
  'app-cdn.minepi.com',
]);

// The language preference is stored twice on purpose, and both writes happen in
// this one request so they cannot drift:
//   - Preference.language is the durable record on the account;
//   - the NEXT_LOCALE cookie is what src/middleware.ts reads when a visitor
//     arrives on a URL with no locale prefix. The cookie name must stay
//     identical to the one in src/middleware.ts.
// A5: the delete scrubs the audit rows and removes the account in one
// transaction. It is a fixed number of statements (two reads, one UPDATE per
// table, one DELETE), not one write per row, so the ceiling is the platform's
// function limit rather than the account's log count. 30 matches the other
// account-facing routes (auth/pi/verify, payments/*, nextauth).
export const maxDuration = 30;

// The transaction's own ceiling, deliberately below maxDuration so a stuck
// statement fails the delete inside the function instead of being killed
// mid-transaction by the platform.
const REDACTION_TX = { maxWait: 5_000, timeout: 20_000 } as const;

const LOCALE_COOKIE = 'NEXT_LOCALE';
const LOCALE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

const languageSchema = z.enum(
  [...SUPPORTED_LOCALES] as [SupportedLocale, ...SupportedLocale[]]
);

const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  image: z
    .string()
    .url()
    .max(2048)
    .refine((u) => u.startsWith('https://'), 'Image URL must use https')
    .refine((u) => {
      try { return ALLOWED_IMAGE_HOSTS.has(new URL(u).hostname); } catch { return false; }
    }, 'Image host is not allowed')
    .optional(),
  language: languageSchema.optional(),
});

// Deleting an account cascades to bookings and payments, so it must be an
// explicit, deliberate request.
const deleteSchema = z.object({ confirm: z.literal('DELETE') });

// AUTH-6: deleting an account is irreversible, so a live session is not enough
// - the person has to have signed in recently. The session carries no issued-at
// of its own, but it carries `expires`, and a header session's expiry is
// exactly one token lifetime (SESSION_TOKEN_TTL_SECONDS) after it was minted,
// so the mint time is derived rather than added as a new claim.
//
// A cookie session's `expires` is NextAuth's own rolling 30-day window, so the
// derived age comes out negative and the check passes: cookie users are not
// asked to sign in again. That is deliberate, not an oversight - deriving an
// age from a 30-day expiry would refuse every cookie user - and it is recorded
// as gap auth6.cookieSessions.
const DELETE_REAUTH_WINDOW_MS = 5 * 60 * 1000;

// The fields the settings page (and the dashboard) read back. Kept in one place
// so GET and PATCH can never return different shapes for the same account.
const accountSelect = {
  id: true,
  email: true,
  name: true,
  image: true,
  piBalance: true,
  piUsername: true,
  piWalletId: true,
  createdAt: true,
  updatedAt: true,
  preferences: { select: { language: true } },
} as const;

export async function GET(_request: NextRequest) {
  try {
    const session = await getSession();

    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: {
        ...accountSelect,
        _count: {
          select: {
            bookings: true,
            reviews: true,
            favorites: true,
          },
        },
      },
    });

    if (!user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    return NextResponse.json(user);
  } catch (error) {
    console.error('Get user error:', safeError(error));
    return NextResponse.json({ error: 'Failed to fetch user' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const session = await getSession();

    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json().catch(() => null);
    const { name, image, language } = updateProfileSchema.parse(body);

    // Preference first: if this write fails the profile is left untouched, so a
    // retry can never end up with the cookie and the profile disagreeing.
    if (language) {
      await prisma.preference.upsert({
        where: { userId: session.user.id },
        create: { userId: session.user.id, language },
        update: { language },
      });
    }

    const user = await prisma.user.update({
      where: { id: session.user.id },
      data: {
        ...(name !== undefined ? { name } : {}),
        ...(image !== undefined ? { image } : {}),
      },
      select: accountSelect,
    });

    const response = NextResponse.json(user);

    if (language) {
      // Not httpOnly: it is a preference cookie, not a credential, and the
      // settings page reads it to keep the switcher showing what is saved.
      response.cookies.set(LOCALE_COOKIE, language, {
        path: '/',
        maxAge: LOCALE_COOKIE_MAX_AGE,
        sameSite: 'lax',
        httpOnly: false,
      });
    }

    return response;
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues[0].message }, { status: 400 });
    }
    console.error('Update user error:', safeError(error));
    return NextResponse.json({ error: 'Failed to update user' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const session = await getSession();

    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // AUTH-6 (1): a stale session cannot delete the account. The flag tells the
    // settings page to send the person through sign-in and back, which is a
    // sign-in, not a support ticket.
    const issuedAtMs = new Date(session.expires).getTime() - SESSION_TOKEN_TTL_SECONDS * 1000;
    const sessionAgeMs = Date.now() - issuedAtMs;
    if (Number.isFinite(sessionAgeMs) && sessionAgeMs > DELETE_REAUTH_WINDOW_MS) {
      return NextResponse.json(
        { error: 'Sign in again to delete your account', reauth: true },
        { status: 401 }
      );
    }

    const confirmation = deleteSchema.safeParse(await request.json().catch(() => null));
    if (!confirmation.success) {
      return NextResponse.json(
        { error: 'Confirmation required: send { "confirm": "DELETE" }' },
        { status: 400 }
      );
    }

    // AUTH-6 (2): a booking that is still live is an obligation to a supplier
    // and to the traveller. The cascade would take it with the account, so the
    // delete waits until every booking is finished or cancelled.
    const liveBookings = await prisma.booking.count({
      where: {
        userId: session.user.id,
        status: { in: ['confirmed', 'refund_requested'] },
      },
    });
    if (liveBookings > 0) {
      return NextResponse.json(
        {
          error:
            `This account has ${liveBookings} active booking${liveBookings === 1 ? '' : 's'}. ` +
            'Finish or cancel them before deleting the account.',
          liveBookings,
        },
        { status: 409 }
      );
    }

    // The schema cascades user -> payments/bookings/payment events, so deleting
    // a user with any money trail would erase the financial records and any
    // pending refund. Refuse until the account has no payment history.
    const paymentTrail = await prisma.payment.count({
      where: {
        userId: session.user.id,
        OR: [
          { status: { in: ['created', 'approved', 'completed', 'refunded'] } },
          { piPaymentId: { not: null } },
          { refundRequestedAt: { not: null } },
        ],
      },
    });
    if (paymentTrail > 0) {
      return NextResponse.json(
        {
          error:
            'This account has payment history and cannot be deleted automatically. Please contact support.',
        },
        { status: 409 }
      );
    }

    // A5. The cascade nulls SecurityLog.userId and AuditLog.userId, so those
    // rows outlive the account — and two writers put the Pi identity inside
    // them (auditLog 'pi_user_verified' carries changes.uid and
    // changes.username; securityLog 'pi_verification_success' carries
    // metadata.username). They are reachable by userId only until the delete
    // runs, so the scrub goes first and the delete last, in one transaction:
    // either the identity and the account are both gone, or neither moved.
    //
    // The writes are one UPDATE per table, not one per row. A per-row loop made
    // the transaction's cost grow with the account's log count, and an account
    // with a few thousand rows would sit in an interactive transaction until
    // Prisma's 5s default killed it — the delete would fail every time, for the
    // accounts that had used the app the longest. Each UPDATE carries the whole
    // batch as a VALUES list, so the statement count is constant: two reads, at
    // most two UPDATEs, one DELETE.
    const userId = session.user.id;
    await prisma.$transaction(async (tx) => {
      const [securityRows, auditRows] = await Promise.all([
        tx.securityLog.findMany({ where: { userId }, select: { id: true, metadata: true } }),
        tx.auditLog.findMany({ where: { userId }, select: { id: true, changes: true } }),
      ]);

      const securityPairs: Prisma.Sql[] = [];
      for (const row of securityRows) {
        const redacted = redactJsonValue(row.metadata);
        if (!redacted.changed) {continue;}
        securityPairs.push(Prisma.sql`(${row.id}, ${JSON.stringify(redacted.value)})`);
      }
      if (securityPairs.length > 0) {
        await tx.$executeRaw(Prisma.sql`
          UPDATE "SecurityLog" AS s
          SET metadata = v.value::jsonb
          FROM (VALUES ${Prisma.join(securityPairs)}) AS v(id, value)
          WHERE s.id = v.id
        `);
      }

      const auditPairs: Prisma.Sql[] = [];
      for (const row of auditRows) {
        const redacted = redactChanges(row.changes);
        if (!redacted.changed) {continue;}
        auditPairs.push(Prisma.sql`(${row.id}, ${redacted.value})`);
      }
      if (auditPairs.length > 0) {
        await tx.$executeRaw(Prisma.sql`
          UPDATE "AuditLog" AS a
          SET changes = v.value::text
          FROM (VALUES ${Prisma.join(auditPairs)}) AS v(id, value)
          WHERE a.id = v.id
        `);
      }

      await tx.user.delete({ where: { id: userId } });
    }, REDACTION_TX);

    return NextResponse.json({ message: 'Account deleted successfully' });
  } catch (error) {
    console.error('Delete user error:', safeError(error));
    return NextResponse.json({ error: 'Failed to delete account' }, { status: 500 });
  }
}
