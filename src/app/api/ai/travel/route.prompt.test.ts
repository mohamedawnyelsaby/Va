// @vitest-environment node
// The route must actually send the guarded prompt, compute "today" where the
// user is, and never hand the prompt back to the user.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';

vi.mock('@/lib/rate-limit', () => ({ checkRateLimit: async () => null }));
vi.mock('@/lib/logger', () => ({ logger: { error: vi.fn(), warn: vi.fn(), log: vi.fn() } }));
vi.mock('@/lib/monitoring/sentry', () => ({ captureException: vi.fn(), captureMessage: vi.fn() }));
vi.mock('@/lib/auth/session', () => ({
  getSession: vi.fn().mockResolvedValue({ user: { id: 'test-user' } }),
}));

import { POST } from '@/app/api/ai/travel/route';

const reply = JSON.stringify({ message: 'I cannot see prices.', brief: null, grounded: [], unknown: 'price' });

let sentPrompt = '';

beforeEach(() => {
  process.env.GEMINI_API_KEY = 'test-key';
  sentPrompt = '';
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body));
    sentPrompt = body.system_instruction?.parts?.[0]?.text ?? body.messages?.[0]?.content ?? '';
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: reply }] } }] }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  }));
});
afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.GEMINI_API_KEY;
});

const ask = (headers: Record<string, string> = {}, body: Record<string, unknown> = {}) =>
  POST(
    new NextRequest('http://localhost/api/ai/travel', {
      method: 'POST',
      headers,
      body: JSON.stringify({ message: 'how much is a hotel in Paris?', history: [], ...body }),
    })
  );

describe('POST /api/ai/travel', () => {
  it('sends the guarded prompt: no booking, no prices, no invention', async () => {
    await ask();
    expect(sentPrompt).toMatch(/You cannot book, reserve, hold, confirm, cancel or pay/i);
    expect(sentPrompt).toMatch(/Never state a price, total, discount or saving/i);
    expect(sentPrompt).toMatch(/must come from the CONTEXT block/i);
  });

  it('computes today in the timezone the user is writing from', async () => {
    await ask({ 'x-vercel-ip-timezone': 'Africa/Cairo' });
    expect(sentPrompt).toMatch(/Today is \d{4}-\d{2}-\d{2} in the user's timezone \(Africa\/Cairo\)/);
  });

  it('accepts the browser timezone in the body when the header is absent', async () => {
    await ask({}, { timezone: 'Asia/Tokyo' });
    expect(sentPrompt).toMatch(/\(Asia\/Tokyo\)/);
  });

  it('never returns the prompt or the rules to the user', async () => {
    const body = await (await ask()).json();
    const asText = JSON.stringify(body);
    expect(body.message).toBe('I cannot see prices.');
    expect(asText).not.toMatch(/CONTEXT block/);
    expect(asText).not.toMatch(/RULES THAT CANNOT BE BROKEN/);
    expect(asText).not.toMatch(/You are Va's travel assistant/);
  });
});
