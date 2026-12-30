// @vitest-environment node
import { describe, it, expect, vi } from 'vitest';
import type { NextRequest } from 'next/server';

const m = vi.hoisted(() => ({ hotelFindUnique: vi.fn() }));

vi.mock('@/lib/db', () => ({ TX_MAX_WAIT_MS: 10_000, TX_TIMEOUT_MS: 15_000, prisma: { hotel: { findUnique: m.hotelFindUnique } } }));

import { GET } from '@/app/api/hotels/[id]/route';

describe('hotel detail visibility', () => {
  it('looks a hotel up only if it names a supplier and an external reference', async () => {
    m.hotelFindUnique.mockResolvedValue(null);
    const res = await GET(
      new Request('http://localhost/api/hotels/h1') as unknown as NextRequest,
      { params: Promise.resolve({ id: 'h1' }) }
    );
    expect(res.status).toBe(404);
    expect(m.hotelFindUnique.mock.calls[0][0].where).toEqual({
      id: 'h1',
      supplier: { not: null },
      externalRef: { not: null },
    });
  });
});
