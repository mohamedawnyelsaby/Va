// @vitest-environment node
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  askForJson,
  callModel,
  extractJson,
  generatePlan,
  aiConfigured,
} from '@/lib/plan/generate';
import { briefSchema, modelPlanSchema, planDocumentSchema } from '@/lib/plan/schema';

vi.mock('@/lib/logger', () => ({ logger: { warn: vi.fn(), error: vi.fn(), log: vi.fn() } }));

const geminiOk = (text: string) =>
  new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }));
const openAiOk = (text: string) =>
  new Response(JSON.stringify({ choices: [{ message: { content: text } }] }));
const geminiCut = (text: string) =>
  new Response(
    JSON.stringify({ candidates: [{ content: { parts: [{ text }] }, finishReason: 'MAX_TOKENS' }] })
  );
const overloaded = () =>
  new Response(
    JSON.stringify({ error: { message: 'This model is currently experiencing high demand.' } }),
    { status: 503 }
  );
const groqOk = (text: string) =>
  new Response(JSON.stringify({ choices: [{ message: { content: text }, finish_reason: 'stop' }] }));
/** Answers by provider, so a retry does not have to be counted in mock order. */
const byProvider = (handlers: { gemini?: () => Response; openai?: () => Response; groq?: () => Response }) =>
  (url: unknown) => {
    const href = String(url);
    if (href.includes('api.groq.com')) {return Promise.resolve((handlers.groq ?? handlers.gemini)!());}
    if (href.includes('api.openai.com')) {return Promise.resolve((handlers.openai ?? handlers.gemini)!());}
    return Promise.resolve((handlers.gemini ?? handlers.groq)!());
  };
const timeout = () =>
  Object.assign(new Error('The operation was aborted due to timeout'), { name: 'TimeoutError' });
const rateLimited = () => new Response(JSON.stringify({ error: { message: 'quota' } }), { status: 429 });

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  process.env.GEMINI_API_KEY = 'test-gemini-key';
  process.env.OPENAI_API_KEY = '';
  process.env.GROQ_API_KEY = '';
  delete process.env.GEMINI_MODELS;
  delete process.env.GROQ_MODEL;
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  process.env.GEMINI_API_KEY = '';
  process.env.OPENAI_API_KEY = '';
  process.env.GROQ_API_KEY = '';
});

const validPlan = JSON.stringify({
  title: '5 days in Istanbul',
  summary: 'Two areas, one long dinner.',
  days: [
    {
      area: 'Sultanahmet',
      items: [{ kind: 'see', title: 'Hagia Sophia', timeOfDay: 'morning' }],
    },
  ],
  checks: ['Visa: confirm with the embassy.'],
});

describe('aiConfigured', () => {
  it('is false with no key at all', () => {
    process.env.GEMINI_API_KEY = '';
    expect(aiConfigured()).toBe(false);
  });

  it('is true with either provider', () => {
    expect(aiConfigured()).toBe(true);
    process.env.GEMINI_API_KEY = '';
    process.env.OPENAI_API_KEY = 'test-openai-key';
    expect(aiConfigured()).toBe(true);
  });
});

describe('callModel', () => {
  it('says ai_unavailable instead of throwing when nothing is configured', async () => {
    process.env.GEMINI_API_KEY = '';
    const result = await callModel('system', 'user');
    expect(result).toEqual({ ok: false, reason: 'ai_unavailable' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('uses the first Gemini model when it answers', async () => {
    fetchMock.mockResolvedValueOnce(geminiOk('{"ok":true}'));
    const result = await callModel('system', 'user');
    expect(result).toEqual({ ok: true, text: '{"ok":true}' });
    expect(String(fetchMock.mock.calls[0][0])).toContain('gemini-3.8-flash');
  });

  it('falls through to the next model after a timeout instead of failing the request', async () => {
    fetchMock.mockRejectedValueOnce(timeout()).mockResolvedValueOnce(geminiOk('{"ok":true}'));
    const result = await callModel('system', 'user');
    expect(result.ok).toBe(true);
    expect(String(fetchMock.mock.calls[1][0])).toContain('gemini-3.5-flash-lite');
  });

  it('reports a timeout when every provider timed out', async () => {
    fetchMock.mockImplementation(() => Promise.reject(timeout()));
    const result = await callModel('system', 'user');
    expect(result).toMatchObject({ ok: false, reason: 'ai_timeout' });
  });

  it('reports busy when the providers rate limited us', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(rateLimited()));
    const result = await callModel('system', 'user');
    expect(result).toMatchObject({ ok: false, reason: 'ai_busy' });
  });

  it('names the provider that is not configured when the chain runs out', async () => {
    process.env.OPENAI_API_KEY = '';
    fetchMock.mockImplementation(() => Promise.resolve(overloaded()));
    const result = await callModel('system', 'user');
    expect(result).toMatchObject({ ok: false, reason: 'ai_busy' });
    if (result.ok) {return;}
    expect(result.detail).toContain('openai: not configured');
  });

  it('names only the providers that are actually missing', async () => {
    process.env.OPENAI_API_KEY = 'test-openai-key';
    process.env.GROQ_API_KEY = 'test-groq-key';
    fetchMock.mockImplementation(() => Promise.resolve(overloaded()));
    const result = await callModel('system', 'user');
    if (result.ok) {return;}
    expect(result.detail).not.toContain('not configured');
  });

  it('marks a reply the provider cut off at the output limit', async () => {
    fetchMock.mockResolvedValueOnce(geminiCut('{"title":"Istanbul","days":['));
    const result = await callModel('system', 'user');
    expect(result).toMatchObject({ ok: true, truncated: true });
  });

  it('does not mark a finished reply as cut off', async () => {
    fetchMock.mockResolvedValueOnce(geminiOk('{"ok":true}'));
    const result = await callModel('system', 'user');
    expect(result).toEqual({ ok: true, text: '{"ok":true}' });
  });

  it('marks an OpenAI reply cut off at max_tokens', async () => {
    process.env.GEMINI_API_KEY = '';
    process.env.OPENAI_API_KEY = 'test-openai-key';
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ choices: [{ message: { content: '{"days":[' }, finish_reason: 'length' }] }))
    );
    const result = await callModel('system', 'user');
    expect(result).toMatchObject({ ok: true, truncated: true });
  });

  it('falls back to OpenAI when Gemini is down', async () => {
    process.env.OPENAI_API_KEY = 'test-openai-key';
    fetchMock.mockImplementation(
      byProvider({
        gemini: () => new Response(JSON.stringify({ error: { message: 'down' } }), { status: 500 }),
        openai: () => openAiOk('{"ok":true}'),
      })
    );
    const result = await callModel('system', 'user');
    expect(result).toEqual({ ok: true, text: '{"ok":true}' });
    expect(fetchMock.mock.calls.some((c) => String(c[0]).includes('api.openai.com'))).toBe(true);
  });

  it('retries a model that is at capacity before moving to the next one', async () => {
    fetchMock
      .mockResolvedValueOnce(overloaded())
      .mockResolvedValueOnce(overloaded())
      .mockResolvedValueOnce(geminiOk('{"ok":true}'));
    const result = await callModel('system', 'user');
    expect(result).toEqual({ ok: true, text: '{"ok":true}' });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(String(fetchMock.mock.calls[1][0])).toContain('gemini-3.8-flash');
    expect(String(fetchMock.mock.calls[2][0])).toContain('gemini-3.8-flash');
  });

  it('names every provider it tried, with how many tries each took', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(overloaded()));
    const result = await callModel('system', 'user');
    expect(result).toMatchObject({ ok: false, reason: 'ai_busy' });
    if (result.ok) {return;}
    expect(result.detail).toContain('gemini-3.8-flash');
    expect(result.detail).toContain('gemini-3.5-flash-lite');
    expect(result.detail).toContain('(3 tries)');
    expect(result.detail).toContain('openai: not configured');
    expect(result.detail).toContain('groq: not configured');
  });

  it('leaves room at the deadline instead of letting one slow model spend it all', async () => {
    const hang = (_url: unknown, init: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init.signal?.addEventListener('abort', () =>
          reject(Object.assign(new Error('The operation was aborted due to timeout'), { name: 'TimeoutError' }))
        );
      });
    fetchMock.mockImplementation(hang);
    const started = Date.now();
    const result = await callModel('system', 'user', { deadline: Date.now() + 9_000 });
    const elapsed = Date.now() - started;
    expect(result).toMatchObject({ ok: false, reason: 'ai_timeout' });
    // Both models get a share, and the chain still ends before the deadline.
    expect(elapsed).toBeLessThan(8_500);
    expect(fetchMock.mock.calls.length).toBeGreaterThanOrEqual(2);
  }, 20_000);

  it('uses Groq when Gemini is down and there is no OpenAI key', async () => {
    process.env.GROQ_API_KEY = 'test-groq-key';
    fetchMock.mockImplementation(
      byProvider({
        gemini: () => new Response(JSON.stringify({ error: { message: 'high demand' } }), { status: 503 }),
        groq: () => groqOk('{"ok":true}'),
      })
    );
    const result = await callModel('system', 'user');
    expect(result).toEqual({ ok: true, text: '{"ok":true}' });
    const groqCall = fetchMock.mock.calls.find((c) => String(c[0]).includes('api.groq.com'));
    expect(String(groqCall?.[0])).toBe('https://api.groq.com/openai/v1/chat/completions');
    const init = groqCall?.[1] as RequestInit & { headers: Record<string, string> };
    const sent = JSON.parse(String(init.body));
    expect(sent.model).toBe('openai/gpt-oss-120b');
    expect(sent.max_completion_tokens).toBe(3000);
    expect(init.headers.Authorization).toBe('Bearer test-groq-key');
  });

  it('does not call Groq when Gemini answers', async () => {
    process.env.GROQ_API_KEY = 'test-groq-key';
    fetchMock.mockResolvedValueOnce(geminiOk('{"ok":true}'));
    const result = await callModel('system', 'user');
    expect(result.ok).toBe(true);
    expect(fetchMock.mock.calls.some((c) => String(c[0]).includes('api.groq.com'))).toBe(false);
  });

  it('marks a Groq reply cut off at max_completion_tokens', async () => {
    process.env.GROQ_API_KEY = 'test-groq-key';
    fetchMock.mockImplementation(
      byProvider({
        gemini: () => new Response(JSON.stringify({ error: { message: 'down' } }), { status: 500 }),
        groq: () => new Response(JSON.stringify({ choices: [{ message: { content: '{"days":[' }, finish_reason: 'length' }] })),
      })
    );
    const result = await callModel('system', 'user');
    expect(result).toMatchObject({ ok: true, truncated: true });
  });
});

describe('extractJson', () => {
  it('reads a bare object', () => {
    expect(extractJson('{"a":1}')).toEqual({ a: 1 });
  });

  it('reads through a code fence and a sentence', () => {
    expect(extractJson('Here you go:\n```json\n{"a":1}\n```')).toEqual({ a: 1 });
  });

  it('returns null when there is no object', () => {
    expect(extractJson('I cannot help with that.')).toBeNull();
    expect(extractJson('{"a":')).toBeNull();
  });
});

describe('askForJson', () => {
  const schema = briefSchema;

  it('repairs once and returns the corrected object', async () => {
    fetchMock
      .mockResolvedValueOnce(geminiOk('not json at all'))
      .mockResolvedValueOnce(
        geminiOk(
          JSON.stringify({
            destination: 'Istanbul',
            startDate: '2026-12-20',
            endDate: '2026-12-22',
            travellers: 2,
          })
        )
      );
    const result = await askForJson(schema, 'system', 'user');
    expect(result.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('asks again, smaller, when the reply was cut off instead of repairing the fragment', async () => {
    fetchMock
      .mockResolvedValueOnce(geminiCut(validPlan.slice(0, 40)))
      .mockResolvedValueOnce(geminiOk(validPlan));
    const result = await askForJson(modelPlanSchema, 'system', 'user', { maxTokens: 5000 });
    expect(result.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const second = JSON.parse(String((fetchMock.mock.calls[1][1] as RequestInit).body));
    const sent = second.contents[0].parts[0].text as string;
    expect(sent).toContain('cut off at the output limit');
    expect(sent).not.toContain('The object to correct');
    expect(second.generationConfig.maxOutputTokens).toBe(5000);
  });

  it('says malformed when the smaller retry is cut off too', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(geminiCut('{"title":"Istanbul","days":[')));
    const result = await askForJson(modelPlanSchema, 'system', 'user', { maxTokens: 5000 });
    expect(result).toMatchObject({ ok: false, reason: 'ai_malformed' });
    if (result.ok) {return;}
    expect(result.detail).toContain('cut off at the output limit');
  });

  it('still repairs a reply that was prose rather than cut off', async () => {
    fetchMock
      .mockResolvedValueOnce(geminiOk('Here is a plan for your trip.'))
      .mockResolvedValueOnce(geminiOk(validPlan));
    const result = await askForJson(modelPlanSchema, 'system', 'user', { maxTokens: 5000 });
    expect(result.ok).toBe(true);
    const second = JSON.parse(String((fetchMock.mock.calls[1][1] as RequestInit).body));
    expect(second.contents[0].parts[0].text).toContain('The object to correct');
  });

  it('says ai_malformed when the repair is also unreadable', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(geminiOk('still not json')));
    const result = await askForJson(schema, 'system', 'user');
    expect(result).toMatchObject({ ok: false, reason: 'ai_malformed' });
  });

  it('does not invent a value when the shape is wrong twice', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(geminiOk('{"destination": 42}')));
    const result = await askForJson(schema, 'system', 'user');
    expect(result.ok).toBe(false);
  });
});

describe('generatePlan', () => {
  const brief = briefSchema.parse({
    destination: 'Istanbul',
    startDate: '2026-12-20',
    endDate: '2026-12-24',
    travellers: 2,
  });

  it('materializes a valid answer into a stored document', async () => {
    fetchMock.mockResolvedValueOnce(geminiOk(validPlan));
    const result = await generatePlan({
      brief,
      today: '2026-12-18',
      timezone: 'Africa/Cairo',
      language: 'English',
      dayCount: 5,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) {return;}
    expect(result.plan.days).toHaveLength(5);
    expect(planDocumentSchema.safeParse(result.plan).success).toBe(true);
    expect(result.plan.days[0].date).toBe('2026-12-20');
  });

  it('passes the failure reason straight through', async () => {
    process.env.GEMINI_API_KEY = '';
    const result = await generatePlan({
      brief,
      today: '2026-12-18',
      timezone: 'UTC',
      language: 'English',
      dayCount: 5,
    });
    expect(result).toEqual({ ok: false, reason: 'ai_unavailable' });
  });
});
