// @vitest-environment node
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { NextResponse, type NextRequest } from 'next/server';

const m = vi.hoisted(() => ({
  requireUser: vi.fn(),
  checkRateLimit: vi.fn(),
  sendA2UPayment: vi.fn(),
  userFindUnique: vi.fn(),
}));

vi.mock('@/lib/auth/guards', () => ({ requireUser: m.requireUser }));
vi.mock('@/lib/rate-limit', () => ({ checkRateLimit: m.checkRateLimit }));
vi.mock('@/lib/pi-network/a2u', () => ({ sendA2UPayment: m.sendA2UPayment }));
vi.mock('@/lib/db', () => ({ TX_MAX_WAIT_MS: 10_000, TX_TIMEOUT_MS: 15_000, prisma: { user: { findUnique: m.userFindUnique } } }));

import { POST } from '@/app/api/dev/a2u-test/route';

const TESTNET_HOST = 'va-pied.vercel.app';

const run = (host: string = TESTNET_HOST) =>
  POST(
    new Request(`https://${host}/api/dev/a2u-test`, {
      method: 'POST',
      headers: { host },
    }) as unknown as NextRequest
  );

beforeEach(() => {
  vi.clearAllMocks();
  m.requireUser.mockResolvedValue({ userId: 'u1' });
  m.checkRateLimit.mockResolvedValue(null);
  m.userFindUnique.mockResolvedValue({ piWalletId: 'pi-uid-1', piUsername: 'tester' });
  m.sendA2UPayment.mockResolvedValue({ identifier: 'pay-1', txid: 'tx-1' });
});
afterEach(() => vi.unstubAllEnvs());

describe('POST /api/dev/a2u-test — the route does not exist off testnet', () => {
  it('is 404 on the mainnet host even when both sandbox flags are set', async () => {
    vi.stubEnv('PI_SANDBOX', 'true');
    vi.stubEnv('NEXT_PUBLIC_PI_SANDBOX', 'true');
    const res = await run('va-mainnet.vercel.app');
    expect(res.status).toBe(404);
    expect(m.sendA2UPayment).not.toHaveBeenCalled();
  });

  it('is 404 on a preview or unknown hostname', async () => {
    vi.stubEnv('PI_SANDBOX', 'true');
    vi.stubEnv('NEXT_PUBLIC_PI_SANDBOX', 'true');
    expect((await run('va-git-preview.vercel.app')).status).toBe(404);
    expect((await run('localhost:3000')).status).toBe(404);
  });

  it('is 404 when only PI_SANDBOX says testnet (one value is not enough)', async () => {
    vi.stubEnv('PI_SANDBOX', 'true');
    vi.stubEnv('NEXT_PUBLIC_PI_SANDBOX', 'false');
    expect((await run()).status).toBe(404);
    expect(m.sendA2UPayment).not.toHaveBeenCalled();
  });

  it('is 404 when only the public sandbox flag says testnet', async () => {
    vi.stubEnv('PI_SANDBOX', 'false');
    vi.stubEnv('NEXT_PUBLIC_PI_SANDBOX', 'true');
    expect((await run()).status).toBe(404);
  });

  it('is 404 when the sandbox flags are simply missing', async () => {
    expect((await run()).status).toBe(404);
  });
});

describe('POST /api/dev/a2u-test — on the testnet deployment', () => {
  beforeEach(() => {
    vi.stubEnv('PI_SANDBOX', 'true');
    vi.stubEnv('NEXT_PUBLIC_PI_SANDBOX', 'true');
  });

  it('still requires a signed-in user', async () => {
    m.requireUser.mockResolvedValue({
      response: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }),
    });
    expect((await run()).status).toBe(401);
    expect(m.sendA2UPayment).not.toHaveBeenCalled();
  });

  it('sends a fixed 0.01 to the caller own Pi uid', async () => {
    const res = await run();
    expect(res.status).toBe(200);
    expect(m.sendA2UPayment).toHaveBeenCalledWith(
      expect.objectContaining({ uid: 'pi-uid-1', amount: 0.01 })
    );
  });
});
