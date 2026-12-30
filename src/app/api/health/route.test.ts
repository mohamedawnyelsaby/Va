// @vitest-environment node
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { NextRequest } from 'next/server';
import { NextRequest as Req } from 'next/server';

const dbMock = vi.hoisted(() => ({ prisma: {} as Record<string, unknown> }));
vi.mock('@/lib/db', () => ({ TX_MAX_WAIT_MS: 10_000, TX_TIMEOUT_MS: 15_000, prisma: dbMock.prisma }));
vi.mock('@/lib/rate-limit', () => ({ checkRateLimit: vi.fn().mockResolvedValue(null) }));

import { GET } from '@/app/api/health/route';

const call = (host: string) =>
  GET(new Req(`https://${host}/api/health?pi=1`, { headers: { host } }) as unknown as NextRequest);

const original = { ...process.env };
beforeEach(() => {
  process.env.PI_API_KEY = 'SECRET-KEY-VALUE-123';
});
afterEach(() => {
  process.env = { ...original };
});

describe('GET /api/health?pi=1', () => {
  it('reports a testnet host built for sandbox as consistent', async () => {
    process.env.NEXT_PUBLIC_PI_SANDBOX = 'true';
    process.env.PI_SANDBOX = 'true';
    const { pi } = await (await call('va-pied.vercel.app')).json();
    expect(pi).toMatchObject({ hostExpects: 'testnet', clientNetwork: 'testnet (sandbox)', clientMatchesHost: true, warning: null });
  });

  it('warns when the MAINNET hostname is served by a sandbox build (the dual-domain trap)', async () => {
    process.env.NEXT_PUBLIC_PI_SANDBOX = 'true';
    process.env.PI_SANDBOX = 'true';
    const { pi } = await (await call('va-mainnet.vercel.app')).json();
    expect(pi.hostExpects).toBe('mainnet');
    expect(pi.clientMatchesHost).toBe(false);
    expect(pi.warning).toMatch(/different Pi network/);
  });

  it('accepts a mainnet hostname served by a non-sandbox build', async () => {
    process.env.NEXT_PUBLIC_PI_SANDBOX = 'false';
    process.env.PI_SANDBOX = 'false';
    const { pi } = await (await call('va-mainnet.vercel.app')).json();
    expect(pi.clientMatchesHost).toBe(true);
  });

  it('warns when the server (PI_SANDBOX) and browser (NEXT_PUBLIC_PI_SANDBOX) switches disagree', async () => {
    process.env.NEXT_PUBLIC_PI_SANDBOX = 'false';
    process.env.PI_SANDBOX = 'true';
    const { pi } = await (await call('va-mainnet.vercel.app')).json();
    expect(pi.clientNetwork).toBe('mainnet');
    expect(pi.serverNetwork).toBe('testnet (sandbox)');
    expect(pi.serverMatchesClient).toBe(false);
    expect(pi.warning).toMatch(/PI_SANDBOX/);
  });

  it('does not judge hostnames it does not know', async () => {
    const { pi } = await (await call('example.org')).json();
    expect(pi.hostExpects).toBeNull();
    expect(pi.clientMatchesHost).toBeNull();
  });

  it('says whether the API key is configured but NEVER returns its value', async () => {
    const res = await call('va-pied.vercel.app');
    const text = await res.text();
    expect(JSON.parse(text).pi.apiKeyConfigured).toBe(true);
    expect(text).not.toContain('SECRET-KEY-VALUE-123');
  });
});

describe('a hung query answers 503 instead of hanging', () => {
  const tables = ['hotel', 'city', 'attraction', 'restaurant', 'user', 'booking', 'favorite', 'payment', 'paymentEvent', 'trip', 'review', 'preference', 'securityLog', 'auditLog'];

  /** Every probe answers at once, so a test can hang exactly one of them. */
  const fillPrisma = (overrides: Record<string, unknown> = {}) => {
    for (const key of Object.keys(dbMock.prisma)) {delete dbMock.prisma[key];}
    dbMock.prisma.$queryRaw = () => Promise.resolve([{ ok: 1 }]);
    for (const table of tables) {dbMock.prisma[table] = { findFirst: () => Promise.resolve(null) };}
    Object.assign(dbMock.prisma, overrides);
  };

  const ask = async () => {
    vi.resetModules();
    const { GET: fresh } = await import('@/app/api/health/route');
    return fresh(new Req('https://app.example/api/health', { headers: { host: 'app.example' } }) as unknown as NextRequest);
  };

  it('a hung query answers 503 instead of hanging', async () => {
    fillPrisma({ hotel: { findFirst: () => new Promise(() => {}) } });

    const res = await ask();

    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body.status).toBe('degraded');
    expect(body.timedOut).toContain('hotel');
  }, 15_000);

  it('serves a healthy answer from the memo without querying again', async () => {
    let cityReads = 0;
    fillPrisma({ city: { findFirst: () => { cityReads++; return Promise.resolve(null); } } });

    const first = await ask();
    // Same module instance: ask() re-imports, so call the second one directly.
    const { GET: same } = await import('@/app/api/health/route');
    const second = await same(new Req('https://app.example/api/health', { headers: { host: 'app.example' } }) as unknown as NextRequest);

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(cityReads).toBe(1);
  }, 15_000);
});
