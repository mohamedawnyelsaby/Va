import { afterEach, expect, it, vi } from 'vitest';
import { callModel } from './generate';

afterEach(() => vi.unstubAllEnvs());

it('starts no provider call once the request deadline has passed', async () => {
  vi.stubEnv('GEMINI_API_KEY', 'test');
  vi.stubEnv('OPENAI_API_KEY', 'test');
  const fetchImpl = vi.fn();
  const result = await callModel('s', 'u', { fetchImpl, deadline: Date.now() - 1 });
  expect(result).toMatchObject({ ok: false, reason: 'ai_timeout' });
  expect(fetchImpl).not.toHaveBeenCalled();
});
