// src/lib/db.ts
import { PrismaClient } from '@prisma/client';

// Every interactive transaction in the app gets an explicit bound. Prisma's
// defaults are short enough that a slow-but-working database fails a booking for
// no reason, and a transaction with no bound can hold a connection until the
// platform kills it.
//
// The constructor-level `transactionOptions` would be one place to set both, but
// @prisma/client 5.8.0 does not type it (tsc: not assignable to 'never'), so the
// per-call convention is what is enforced: every `prisma.$transaction(fn, ...)`
// passes these two. Closing that gap needs a Prisma upgrade, which is the
// owner's call, not a blocker for the behaviour (DATA-5, DATA-6).
export const TX_MAX_WAIT_MS = 10_000;
export const TX_TIMEOUT_MS = 15_000;

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['query', 'error', 'warn'] : ['error'],
  });

if (process.env.NODE_ENV !== 'production') {globalForPrisma.prisma = prisma;}

export default prisma;
