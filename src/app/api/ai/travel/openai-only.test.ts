// @vitest-environment node
//
// The route refused to run without GEMINI_API_KEY, even when OPENAI_API_KEY was
// configured - and everything below that check already handles a missing Gemini
// key: the model loop yields no models and the OpenAI branch runs. So a working
// OpenAI-only deployment answered 500 "AI service not available" for every
// message (DATA-11).
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { NextRequest } from 'next/server';

const m = vi.hoisted(() => ({ getSession: vi.fn() }));

vi.mock('@/lib/auth/session', () => ({ getSession: m.getSession }));
vi.mock('@/lib/rate-limit', () => ({ checkRateLimit: vi.fn().mockResolvedValue(null) }));
vi.mock('@/lib/monitoring/sentry', () => ({ captureException: vi.fn(), captureMessage: vi.fn() }));
vi.mock('@/lib/logger', () => ({ logger: { log: vi.fn(), warn: vi.fn(), error: vi.fn() } }));

import { POST } from '@/app/api/ai/travel/route';

const ask = () =>
  POST(
    new Request('http://localhost/api/ai/travel', {
      method: 'POST',
      body: JSON.stringify({ message: 'hello', history: [] }),
    }) as unknown as NextRequest
  );

const openAiOk = () =>
  new Response(
    JSON.stringify({ choices: [{ message: { content: '{"message":"hi from openai","action":"chat"}' } }] })
  );

beforeEach(() => {
  m.getSession.mockResolvedValue({ user: { id: 'user-1' } });
  vi.stubGlobal('fetch', vi.fn().mockImplementation(() => Promise.resolve(openAiOk())));
});

afterEach(() => {
  vi.unstubAllGlobals();
  delete (process.env as Record<string, string | undefined>).GEMINI_API_KEY;
  delete (process.env as Record<string, string | undefined>).OPENAI_API_KEY;
});

describe('an OpenAI-only deployment', () => {
  it('answers with only an OpenAI key configured', async () => {
    delete (process.env as Record<string, string | undefined>).GEMINI_API_KEY;
    process.env.OPENAI_API_KEY = 'test-openai-key';

    const res = await ask();

    expect(res.status).toBe(200);
    expect((await res.json()).message).toBe('hi from openai');
  });

  it('still refuses when neither key is configured', async () => {
    delete (process.env as Record<string, string | undefined>).GEMINI_API_KEY;
    delete (process.env as Record<string, string | undefined>).OPENAI_API_KEY;

    const res = await ask();

    expect(res.status).toBe(500);
    expect((await res.json()).message).toBe('AI service not available');
  });
});
