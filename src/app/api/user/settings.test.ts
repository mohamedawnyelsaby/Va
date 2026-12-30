// @vitest-environment node
//
// The settings page saves through PATCH /api/user. These tests pin what that
// request must do: store the display name, store the language in the profile
// and in the NEXT_LOCALE cookie src/middleware.ts reads, and refuse anything
// the app cannot honour (an unsupported language, a name of one character).
import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { NextRequest } from 'next/server';

const m = vi.hoisted(() => ({
  userUpdate: vi.fn(),
  preferenceUpsert: vi.fn(),
  paymentCount: vi.fn(),
  userDelete: vi.fn(),
}));

vi.mock('next-auth', () => ({
  getServerSession: vi.fn().mockResolvedValue({ user: { id: 'u1' } }),
}));
vi.mock('@/lib/auth/options', () => ({ authOptions: {} }));
vi.mock('@/lib/db', () => ({
  TX_MAX_WAIT_MS: 10_000, TX_TIMEOUT_MS: 15_000, prisma: {
    user: { update: m.userUpdate, delete: m.userDelete },
    preference: { upsert: m.preferenceUpsert },
    payment: { count: m.paymentCount },
  },
}));

import { getServerSession } from 'next-auth';
import { PATCH } from '@/app/api/user/route';

const patch = (body: unknown) =>
  PATCH(
    new Request('http://localhost/api/user', {
      method: 'PATCH',
      body: JSON.stringify(body),
    }) as unknown as NextRequest
  );

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getServerSession).mockResolvedValue({ user: { id: 'u1' } } as never);
  m.userUpdate.mockResolvedValue({
    id: 'u1',
    email: 'm@example.com',
    name: 'Mohamed Awad',
    image: null,
    piBalance: 0,
    piUsername: null,
    piWalletId: null,
    createdAt: new Date(0),
    updatedAt: new Date(0),
    preferences: { language: 'ar' },
  });
  m.preferenceUpsert.mockResolvedValue({ userId: 'u1', language: 'ar' });
  m.paymentCount.mockResolvedValue(0);
  m.userDelete.mockResolvedValue({});
});

describe('PATCH /api/user (settings save path)', () => {
  it('saves the display name and the language preference', async () => {
    const res = await patch({ name: 'Mohamed Awad', language: 'ar' });

    expect(res.status).toBe(200);

    // Profile row: the durable record of the language.
    expect(m.preferenceUpsert).toHaveBeenCalledWith({
      where: { userId: 'u1' },
      create: { userId: 'u1', language: 'ar' },
      update: { language: 'ar' },
    });

    // Display name, and only the fields that were sent.
    const updateArg = m.userUpdate.mock.calls[0][0];
    expect(updateArg.where).toEqual({ id: 'u1' });
    expect(updateArg.data).toEqual({ name: 'Mohamed Awad' });
  });

  it('returns the stored account so the page can show what was saved', async () => {
    const res = await patch({ name: 'Mohamed Awad', language: 'ar' });
    const body = await res.json();

    expect(body.name).toBe('Mohamed Awad');
    expect(body.preferences).toEqual({ language: 'ar' });
    expect(m.userUpdate.mock.calls[0][0].select).toMatchObject({
      name: true,
      preferences: { select: { language: true } },
    });
  });

  it('sets the NEXT_LOCALE cookie so the choice survives a visit without a locale in the URL', async () => {
    const res = await patch({ language: 'ar' });
    expect(res.status).toBe(200);

    const cookie = res.cookies.get('NEXT_LOCALE');
    expect(cookie?.value).toBe('ar');
  });

  it('leaves the language record alone when the request does not change it', async () => {
    const res = await patch({ name: 'Mohamed Awad' });

    expect(res.status).toBe(200);
    expect(m.preferenceUpsert).not.toHaveBeenCalled();
    expect(res.cookies.get('NEXT_LOCALE')).toBeUndefined();
  });

  it('rejects a language the app is not translated into, and writes nothing', async () => {
    const res = await patch({ language: 'fr' });

    expect(res.status).toBe(400);
    expect(m.preferenceUpsert).not.toHaveBeenCalled();
    expect(m.userUpdate).not.toHaveBeenCalled();
  });

  it('rejects a one-character display name, and writes nothing', async () => {
    const res = await patch({ name: 'M' });

    expect(res.status).toBe(400);
    expect(m.userUpdate).not.toHaveBeenCalled();
  });

  it('needs a session', async () => {
    vi.mocked(getServerSession).mockResolvedValueOnce(null);

    const res = await patch({ name: 'Mohamed Awad', language: 'ar' });

    expect(res.status).toBe(401);
    expect(m.userUpdate).not.toHaveBeenCalled();
  });
});
