// @vitest-environment node
//
// The CSP report endpoint. It is public, so it has to be cheap, and it writes
// to a log someone will read, so it has to be careful: no query strings, no
// tokens, no raw body.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';
import { logger } from '@/lib/logger';

vi.mock('@/lib/logger', () => ({
  logger: { log: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));
vi.mock('@/lib/rate-limit', () => ({ checkRateLimit: vi.fn().mockResolvedValue(null) }));

import { POST } from '@/app/api/csp-report/route';
import { classifyApi } from '@/lib/security/api-policy';
import { checkRateLimit } from '@/lib/rate-limit';
import { NextResponse } from 'next/server';

const post = (body: string, headers: Record<string, string> = {}) =>
  POST(
    new NextRequest('https://va.pi/api/csp-report', {
      method: 'POST',
      body,
      headers: { 'content-type': 'application/json', ...headers },
    })
  );

const lastWarn = () => String((logger.warn as unknown as { mock: { calls: unknown[][] } }).mock.calls.at(-1)?.[0] ?? '');

beforeEach(() => { vi.clearAllMocks(); });
afterEach(() => { vi.clearAllMocks(); });

describe('POST /api/csp-report', () => {
  it('accepts a legacy report, answers 204 and logs one structured line', async () => {
    const res = await post(
      JSON.stringify({
        'csp-report': {
          'effective-directive': 'script-src',
          'blocked-uri': 'https://evil.example/x.js?token=SUPERSECRET',
          'document-uri': 'https://va.pi/en/search?q=cairo&token=SUPERSECRET',
          disposition: 'report',
        },
      })
    );

    expect(res.status).toBe(204);
    const line = lastWarn();
    expect(line).toContain('directive=script-src');
    expect(line).toContain('blocked=https://evil.example/x.js');
    expect(line).toContain('document=https://va.pi/en/search');
    // Nothing that could carry a secret or a search term reaches the log.
    expect(line).not.toContain('SUPERSECRET');
    expect(line).not.toContain('q=cairo');
    expect(line).not.toContain('token=');
  });

  it('accepts the Reporting API array shape', async () => {
    const res = await post(
      JSON.stringify([
        { type: 'csp-violation', body: { effectiveDirective: 'img-src', blockedURL: 'https://evil.example/a.png?x=1', documentURL: 'https://va.pi/ar' } },
      ])
    );
    expect(res.status).toBe(204);
    expect(lastWarn()).toContain('directive=img-src');
    expect(lastWarn()).not.toContain('x=1');
  });

  it('ignores a body that is not a report, without logging it', async () => {
    const res = await post(JSON.stringify({ hello: 'world' }));
    expect(res.status).toBe(204);
    expect(logger.warn).not.toHaveBeenCalled();
  });

  it('ignores malformed JSON', async () => {
    const res = await post('not json at all');
    expect(res.status).toBe(204);
    expect(logger.warn).not.toHaveBeenCalled();
  });

  it('refuses an oversized body without reading it into the log', async () => {
    const res = await post('x'.repeat(20 * 1024), { 'content-length': String(20 * 1024) });
    expect(res.status).toBe(204);
    expect(logger.warn).not.toHaveBeenCalled();
  });

  it('is reachable without a session: the browser sends it for signed-out pages', () => {
    expect(classifyApi('/api/csp-report', 'POST')).toBe('public');
  });
});

describe('the report endpoint is rate limited', () => {
  const body = JSON.stringify({
    'csp-report': {
      'effective-directive': 'script-src',
      'blocked-uri': 'https://evil.example/x.js',
      'document-uri': 'https://va.pi/en/hotels',
      disposition: 'report',
    },
  });

  it('asks the shared limiter, and still answers 204 when a caller is over it', async () => {
    (checkRateLimit as unknown as { mockResolvedValueOnce: (v: unknown) => void })
      .mockResolvedValueOnce(NextResponse.json({ error: 'Too many requests' }, { status: 429 }));

    const res = await post(body);

    // A browser must never be shown an error for a report it cannot retry.
    expect(res.status).toBe(204);
    expect(checkRateLimit).toHaveBeenCalled();
    // Over the limit means dropped: nothing is written to the log.
    expect(logger.warn).not.toHaveBeenCalled();
  });

  it('still logs a report from a caller under the limit', async () => {
    (checkRateLimit as unknown as { mockResolvedValue: (v: unknown) => void }).mockResolvedValue(null);
    const res = await post(body);
    expect(res.status).toBe(204);
    expect(logger.warn).toHaveBeenCalled();
  });
});
