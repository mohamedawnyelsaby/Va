// src/app/api/health/route.ts
// Health check for Railway / Docker / uptime monitors.
//
// FIX: this endpoint is public, and it used to return raw database error text,
// the names of missing environment variables, memory and uptime figures. It
// now reveals only whether the app is up and whether the database answers.
//
// DIAGNOSTIC (opt-in): GET /api/health?probe=1 additionally reads one row from
// each main table and reports, per table, either "ok" or the Prisma error CODE
// (+ the missing column/table name for P2022/P2021). That is how to tell from a
// phone — no log access needed — whether a failure is "can't reach the DB"
// (P1xxx) or "the DB schema is behind the code" (P2021/P2022). Never returns
// messages, connection details or row data; the schema itself is public (the
// repo is open source). Rate limited because it runs several queries.

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { checkRateLimit } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

// Prisma errors are recognised by SHAPE (their `code`), the same way
// isUniqueViolation() does, rather than with instanceof: it keeps working
// across Prisma versions and module boundaries.
interface PrismaLikeError {
  code?: unknown;          // "P2022" ... on request errors
  errorCode?: unknown;     // "P1001" ... on initialization errors
  meta?: { column?: unknown; table?: unknown };
}

// A probe that hangs holds the whole check open: Railway and the uptime monitors
// time out with no answer at all, which reads as "the service is down" when the
// truth may be one slow table. Every probe is bounded, and a bound that trips is
// reported by name (DATA-15).
const PROBE_TIMEOUT_MS = 2_000;
// A flapping 503 is worse than a slightly stale one: a healthy answer is reused
// for this long, and any non-healthy answer clears it so the next request really
// probes again.
const HEALTH_MEMO_MS = 10_000;
let lastHealthy: { at: number; body: unknown } | null = null;

function describeProbeError(error: unknown): string {
  const e = (typeof error === 'object' && error !== null ? error : {}) as PrismaLikeError;
  const code = typeof e.code === 'string' ? e.code : typeof e.errorCode === 'string' ? e.errorCode : null;
  if (!code) {return 'ERROR';}
  const where = typeof e.meta?.column === 'string' ? e.meta.column : typeof e.meta?.table === 'string' ? e.meta.table : '';
  return where ? `${code} ${where}` : code;
}

async function probe(read: () => Promise<unknown>, ms = PROBE_TIMEOUT_MS): Promise<string> {
  try {
    return await Promise.race([
      read().then(() => 'ok').catch(describeProbeError),
      new Promise<string>((resolve) => setTimeout(() => resolve('timeout'), ms)),
    ]);
  } catch {
    return 'ERROR';
  }
}

// Which Pi network each public hostname is registered for in the Pi Developer
// Portal (see the validation keys in middleware.ts). A deployment can only serve
// ONE network: the server talks to Pi with a single PI_API_KEY, and that key
// belongs to either the Testnet app or the Mainnet app.
const HOST_NETWORK: Record<string, 'testnet' | 'mainnet'> = {
  'va-pied.vercel.app': 'testnet',
  'va-mainnet.vercel.app': 'mainnet',
};

/** GET /api/health?pi=1 : Pi configuration check. Never returns secret values. */
function piConfigReport(host: string) {
  const clientIsSandbox = process.env.NEXT_PUBLIC_PI_SANDBOX === 'true';
  const hostExpects = HOST_NETWORK[host.toLowerCase()] ?? null;
  const clientMatchesHost = hostExpects ? (hostExpects === 'testnet') === clientIsSandbox : null;
  // PI_SANDBOX (server: A2U network, dev route) and NEXT_PUBLIC_PI_SANDBOX
  // (browser SDK) are independent variables that must always agree.
  const serverIsSandbox = process.env.PI_SANDBOX === 'true';
  const serverMatchesClient = serverIsSandbox === clientIsSandbox;
  return {
    host,
    // What the browser SDK is told at build time (Pi.init({ sandbox })).
    clientNetwork: clientIsSandbox ? 'testnet (sandbox)' : 'mainnet',
    // What the server uses for A2U / refunds (PI_SANDBOX).
    serverNetwork: serverIsSandbox ? 'testnet (sandbox)' : 'mainnet',
    apiKeyConfigured: Boolean(process.env.PI_API_KEY),
    hostExpects,
    clientMatchesHost,
    serverMatchesClient,
    warning:
      !serverMatchesClient
        ? 'PI_SANDBOX (server) and NEXT_PUBLIC_PI_SANDBOX (browser) disagree: refunds/A2U would go to a different Pi network than the one users pay on.'
        : clientMatchesHost === false
        ? 'This hostname is registered for a different Pi network than this deployment is built for. Payments here would be created on one network and verified on the other.'
        : null,
  };
}

export async function GET(request: NextRequest) {
  const timestamp = new Date().toISOString();
  const wantsProbe = request.nextUrl.searchParams.get('probe') === '1';

  // Every variant is limited: even the plain check runs a query per table, so an
  // open one can drain the database connection pool.
  const limited = await checkRateLimit(request, 'search');
  if (limited) {return limited;}

  if (request.nextUrl.searchParams.get('pi') === '1') {
    return NextResponse.json(
      { pi: piConfigReport(request.headers.get('host') ?? ''), timestamp },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  }

  if (lastHealthy && Date.now() - lastHealthy.at < HEALTH_MEMO_MS) {
    return NextResponse.json(lastHealthy.body, {
      status: 200,
      headers: { 'Cache-Control': 'no-store' },
    });
  }

  // The default health check checks the schema too: a database that answers but
  // is missing tables or columns is not healthy, and this is what Railway and
  // the uptime monitors read. ?probe=1 adds the per-table detail to the body.
  {
    const [connection, hotel, city, attraction, restaurant, user, booking, favorite, payment, paymentEvent, trip, review, preference, securityLog, auditLog] = await Promise.all([
      probe(() => prisma.$queryRaw`SELECT 1`),
      probe(() => prisma.hotel.findFirst()),
      probe(() => prisma.city.findFirst()),
      probe(() => prisma.attraction.findFirst()),
      probe(() => prisma.restaurant.findFirst()),
      probe(() => prisma.user.findFirst({ select: { id: true } })),
      probe(() => prisma.booking.findFirst()),
      probe(() => prisma.favorite.findFirst()),
      // The refund workflow and the payment idempotency key live on Payment,
      // and the tables below are read on paths a database missing them would
      // break silently (refunds, saved plans, reviews, security audit).
      // findFirst() with no select reads every column, so a column that is
      // missing answers P2022 instead of "healthy".
      probe(() => prisma.payment.findFirst()),
      probe(() => prisma.paymentEvent.findFirst()),
      probe(() => prisma.trip.findFirst()),
      probe(() => prisma.review.findFirst()),
      probe(() => prisma.preference.findFirst()),
      probe(() => prisma.securityLog.findFirst()),
      probe(() => prisma.auditLog.findFirst()),
    ]);
    // `user` selects only the id on purpose (no personal data is read), so also
    // check the two columns added later by name.
    const userColumns = await probe(() => prisma.user.findFirst({ select: { resetTokenHash: true, resetTokenExpiry: true } }));

    const probes = { connection, hotel, city, attraction, restaurant, user, userColumns, booking, favorite, payment, paymentEvent, trip, review, preference, securityLog, auditLog };
    const allOk = Object.values(probes).every((v) => v === 'ok');
    // A probe that ran out of time is named: "degraded" alone sends whoever is on
    // call looking at everything, and this says which table to look at.
    const timedOut = Object.entries(probes).filter(([, value]) => value === 'timeout').map(([name]) => name);
    const body = wantsProbe
      ? { status: allOk ? 'healthy' : 'degraded', timestamp, timedOut, probe: probes }
      : { status: allOk ? 'healthy' : 'degraded', timestamp, timedOut };
    if (allOk) {
      lastHealthy = { at: Date.now(), body };
    } else {
      lastHealthy = null;
    }
    return NextResponse.json(body, { status: allOk ? 200 : 503, headers: { 'Cache-Control': 'no-store' } });
  }

}
