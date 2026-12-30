// @vitest-environment node
//
// The Pi verification route handles the two identifiers that identify a person
// most directly: the client IP and the Pi uid. Neither may reach the server log
// in the clear, and the log still has to stay usable to follow one request.
//
// The logger is deliberately NOT mocked here: what matters is what actually
// reaches console.*, because that is what the platform ships to its log store.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { NextRequest } from 'next/server';

const m = vi.hoisted(() => ({
  verifyPiUser: vi.fn(),
  userFindUnique: vi.fn(),
  securityLogCreate: vi.fn(),
  getVerifiedToken: vi.fn(),
  issueSessionTokenForUser: vi.fn(),
}));

vi.mock('@/lib/monitoring/sentry', () => ({
  captureException: vi.fn(),
  captureMessage: vi.fn(),
}));
vi.mock('@/lib/pi-network/platform-api', () => ({ verifyPiUser: m.verifyPiUser }));
vi.mock('@/lib/pi-network/verified-token-cache', () => ({
  getVerifiedToken: m.getVerifiedToken,
  rememberVerifiedToken: vi.fn(),
}));
vi.mock('@/lib/auth/session', () => ({ issueSessionTokenForUser: m.issueSessionTokenForUser }));
vi.mock('@/lib/db', () => ({
  TX_MAX_WAIT_MS: 10_000, TX_TIMEOUT_MS: 15_000, prisma: {
    securityLog: { create: m.securityLogCreate },
    user: { findUnique: m.userFindUnique },
    $transaction: vi.fn(),
  },
}));

import { POST } from '@/app/api/auth/pi/verify/route';

let logged: string[] = [];

const logText = () => logged.join('\n');

const call = (ip: string, body: Record<string, string>) =>
  POST(
    new Request('http://localhost/api/auth/pi/verify', {
      method: 'POST',
      headers: { 'x-real-ip': ip, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }) as unknown as NextRequest
  );

beforeEach(() => {
  vi.clearAllMocks();
  m.userFindUnique.mockResolvedValue(null);
  m.securityLogCreate.mockResolvedValue({});
  m.getVerifiedToken.mockReturnValue(null);
  logged = [];
  for (const level of ['log', 'info', 'warn', 'error'] as const) {
    vi.spyOn(console, level).mockImplementation((...args: unknown[]) => {
      logged.push(args.map((a) => (typeof a === 'string' ? a : JSON.stringify(a))).join(' '));
    });
  }
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('pi/verify — what the log is allowed to say', () => {
  it('never logs the client IP, and still logs one traceable request line', async () => {
    m.verifyPiUser.mockRejectedValue(new Error('Invalid Pi access token'));

    const res = await call('203.0.113.77', { accessToken: 'tok', uid: 'pi_uid_one' });

    expect(res.status).toBe(401);
    expect(logText()).not.toContain('203.0.113.77');
    expect(logText()).toContain('Pi verification request from');
  });

  it('never logs the Pi uid when a uid mismatch is reported', async () => {
    m.verifyPiUser.mockResolvedValue({ uid: 'pi_uid_received', username: 'someone' });

    const res = await call('198.51.100.9', { accessToken: 'tok', uid: 'pi_uid_expected' });

    expect(res.status).toBe(403);
    expect(logText()).not.toContain('pi_uid_expected');
    expect(logText()).not.toContain('pi_uid_received');
    expect(logText()).toMatch(/UID mismatch! Expected: [0-9a-f]{12}, Got: [0-9a-f]{12}/);
  });

  it('never logs the Pi uid on a token cache hit', async () => {
    m.getVerifiedToken.mockReturnValue({ uid: 'pi_uid_cached', username: 'someone' });
    m.userFindUnique.mockResolvedValue({
      id: 'u1',
      role: 'user',
      tier: 'free',
      password: 'hash',
      isActive: true,
      sessionVersion: 1,
    });
    m.issueSessionTokenForUser.mockResolvedValue('signed.token');

    const res = await call('198.51.100.10', { accessToken: 'tok', uid: 'pi_uid_cached' });

    expect(res.status).toBe(200);
    expect(logText()).not.toContain('pi_uid_cached');
    expect(logText()).toContain('Cache hit for');
  });
});
