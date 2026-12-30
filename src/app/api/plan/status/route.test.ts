// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest';

const m = vi.hoisted(() => ({
  session: vi.fn(),
  tripFindMany: vi.fn(),
  aiConfigured: vi.fn(),
}));

vi.mock('next-auth', () => ({ getServerSession: m.session }));
vi.mock('@/lib/auth/options', () => ({ authOptions: {} }));
vi.mock('@/lib/db', () => ({ TX_MAX_WAIT_MS: 10_000, TX_TIMEOUT_MS: 15_000, prisma: { trip: { findMany: m.tripFindMany } } }));
vi.mock('@/lib/plan/generate', () => ({ aiConfigured: m.aiConfigured }));
vi.mock('@/lib/logger', () => ({ logger: { warn: vi.fn(), error: vi.fn(), log: vi.fn() } }));

import { GET } from '@/app/api/plan/status/route';

beforeEach(() => {
  vi.clearAllMocks();
  m.session.mockResolvedValue(null);
  m.tripFindMany.mockResolvedValue([]);
});

describe('GET /api/plan/status', () => {
  it('says the planner is off when no key is configured, without needing a session', async () => {
    m.aiConfigured.mockReturnValue(false);
    const body = await (await GET()).json();
    expect(body.available).toBe(false);
    expect(body.reason).toBe('no_key');
    expect(body.signedIn).toBe(false);
  });

  it('reports a signed-in traveller and how much of the free allowance is left', async () => {
    m.aiConfigured.mockReturnValue(true);
    m.session.mockResolvedValue({ user: { id: 'u1' } });
    m.tripFindMany.mockResolvedValue([
      { createdAt: new Date() },
      { createdAt: new Date() },
    ]);
    const body = await (await GET()).json();
    expect(body.available).toBe(true);
    expect(body.signedIn).toBe(true);
    expect(body.used).toBe(2);
    expect(body.limit).toBe(5);
  });

  it('still answers when the database cannot be read', async () => {
    m.aiConfigured.mockReturnValue(true);
    m.session.mockRejectedValue(new Error('no db'));
    const body = await (await GET()).json();
    expect(body.available).toBe(true);
    expect(body.signedIn).toBe(false);
  });
});
