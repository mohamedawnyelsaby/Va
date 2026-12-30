// @vitest-environment node
//
// POST /api/plan/[id]/edit is a read-modify-write across an AI call: the route
// reads the plan, two of its six edits ask a model for a fragment, and only
// then does it save. Two tabs on the same trip therefore race, and before this
// test the second save won silently - prisma.trip.update({ where: { id } })
// always matches, so the first tab's edit was gone with no error and no trace.
//
// These two tests pin the compare-and-set the schema comment asked for
// (prisma/schema.prisma, planVersion): the save must carry the version that was
// read before the model call, and a save whose version has moved on must fail
// loudly instead of overwriting.
//
// The database is faked here rather than mocked at the call site: the fake
// keeps one Trip row and only applies a write whose WHERE clause still matches
// it, which is exactly the guarantee a real compare-and-set gets from Postgres.
import { describe, it, expect, vi, beforeEach } from 'vitest';

const fake = vi.hoisted(() => {
  type Row = { id: string; title: string; plan: unknown; planVersion: number };
  const row: Row = { id: 'trip_1', title: '', plan: null, planVersion: 1 };

  /** Set by a test to run while the route is inside its model call. */
  const duringModelCall: { run: (() => void) | null } = { run: null };

  const apply = (data: Record<string, unknown>) => {
    if (data.plan !== undefined) {row.plan = data.plan;}
    if (typeof data.title === 'string') {row.title = data.title;}
    const version = data.planVersion as number | { increment?: number } | undefined;
    if (typeof version === 'number') {row.planVersion = version;}
    if (version && typeof version === 'object' && typeof version.increment === 'number') {
      row.planVersion += version.increment;
    }
  };

  const prisma = {
    trip: {
      // The read before the model call. Returns the whole row, as the route's
      // `select` only narrows it.
      findFirst: vi.fn(async () => ({ id: row.id, plan: row.plan, planVersion: row.planVersion })),
      // The old, unguarded write. Kept so the fake still runs against the
      // unfixed route and the tests below can be shown to fail on it.
      update: vi.fn(async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        if (where.id !== row.id) {throw new Error('record not found');}
        apply(data);
        return { id: row.id };
      }),
      // A compare-and-set: matches only while the row still has the version in
      // the WHERE clause.
      updateMany: vi.fn(
        async ({
          where,
          data,
        }: {
          where: { id: string; planVersion?: number };
          data: Record<string, unknown>;
        }) => {
          if (where.id !== row.id) {return { count: 0 };}
          if (typeof where.planVersion === 'number' && where.planVersion !== row.planVersion) {
            return { count: 0 };
          }
          apply(data);
          return { count: 1 };
        }
      ),
    },
  };

  return { row, prisma, duringModelCall };
});

vi.mock('@/lib/db', () => ({ TX_MAX_WAIT_MS: 10_000, TX_TIMEOUT_MS: 15_000, prisma: fake.prisma, default: fake.prisma }));

vi.mock('@/lib/auth/session', () => ({
  getSession: vi.fn(async () => ({ user: { id: 'user_1' } })),
}));

vi.mock('@/lib/rate-limit', () => ({
  checkRateLimit: vi.fn(async () => null),
}));

// The model call is where the window is. The mock runs `duringModelCall`
// first, which is the second tab saving while the first is still waiting.
vi.mock('@/lib/plan/generate', () => ({
  FAILURE_STATUS: { ai_unavailable: 503, ai_timeout: 504, ai_busy: 503, ai_malformed: 502 },
  generateAddedItem: vi.fn(async () => {
    fake.duringModelCall.run?.();
    return { ok: true, value: { kind: 'eat', title: 'Fado bar in Alfama', timeOfDay: 'evening' } };
  }),
  generateDay: vi.fn(async () => ({ ok: false, reason: 'ai_unavailable' })),
  generateReplacementItem: vi.fn(async () => ({ ok: false, reason: 'ai_unavailable' })),
}));

import { POST } from '@/app/api/plan/[id]/edit/route';
import type { PlanDocument } from '@/lib/plan/schema';

function plan(title: string, firstItem: string): PlanDocument {
  return {
    schemaVersion: 1,
    title,
    brief: {
      destination: 'Lisbon',
      startDate: '2027-03-01',
      endDate: '2027-03-02',
      travellers: 2,
      budget: null,
      pace: 'balanced',
      interests: [],
    },
    summary: '',
    days: [
      {
        dayNumber: 1,
        date: '2027-03-01',
        items: [{ kind: 'see', title: firstItem, timeOfDay: 'morning', id: 'itm_1' }],
      },
      { dayNumber: 2, date: '2027-03-02', items: [] },
    ],
    checks: ['Opening hours and ticket prices: confirm with the venue before you go.'],
    generatedAt: '2026-12-01T00:00:00.000Z',
    promptVersion: 1,
  };
}

function editRequest(body: Record<string, unknown>): Request {
  return new Request('http://localhost/api/plan/trip_1/edit', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

function callRoute(body: Record<string, unknown>) {
  // The route only uses the request and the awaited params.
  return POST(editRequest(body) as never, { params: Promise.resolve({ id: 'trip_1' }) });
}

const FIRST_READ_VERSION = 3;

beforeEach(() => {
  fake.prisma.trip.findFirst.mockClear();
  fake.prisma.trip.update.mockClear();
  fake.prisma.trip.updateMany.mockClear();
  fake.duringModelCall.run = null;
  fake.row.plan = plan('Lisbon in March', 'Alfama walk');
  fake.row.title = 'Lisbon in March';
  fake.row.planVersion = FIRST_READ_VERSION;
});

describe('POST /api/plan/[id]/edit - concurrent saves', () => {
  it('rejects the losing writer of a lost update instead of overwriting it', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    // The second tab: it saves its own edit while this request is inside the
    // model call. That moves the stored version on from the one this request
    // read, and it is the save that must survive.
    const otherTab = plan('Lisbon in March', 'Alfama walk, then the castle');
    fake.duringModelCall.run = () => {
      fake.row.plan = otherTab;
      fake.row.planVersion = FIRST_READ_VERSION + 1;
    };

    const response = await callRoute({ op: 'item.add', dayNumber: 2, instruction: 'a fado bar' });

    // 409 Conflict, in the shape the route already uses for its other
    // conflicts: { error: '<code>' }.
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: 'version_conflict' });

    // The other tab's save is still there, untouched.
    expect(fake.row.planVersion).toBe(FIRST_READ_VERSION + 1);
    expect(fake.row.plan).toBe(otherTab);
    warn.mockRestore();
  });

  it('saves a normal edit and increments planVersion', async () => {
    const response = await callRoute({ op: 'item.remove', itemId: 'itm_1' });

    expect(response.status).toBe(200);
    const body = await response.json();
    // Same success shape as before: the plan, and droppedDays only when days
    // were dropped.
    expect(body.plan.title).toBe('Lisbon in March');
    expect(body.plan.days[0].items).toEqual([]);

    // The write landed, and the version moved on so the next reader sees it.
    expect(fake.row.planVersion).toBe(FIRST_READ_VERSION + 1);
    expect((fake.row.plan as PlanDocument).days[0].items).toEqual([]);
  });
});
