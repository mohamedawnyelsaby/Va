// @vitest-environment node
import { describe, it, expect, vi } from 'vitest';
import { checkRateLimit, getClientId } from '@/lib/rate-limit';

const req = (headers: Record<string, string> = {}) =>
  new Request('http://localhost/api/x', { method: 'POST', headers });

describe('getClientId', () => {
  it('prefers platform-set headers over a spoofable x-forwarded-for', () => {
    expect(
      getClientId(req({ 'x-vercel-forwarded-for': '1.1.1.1', 'x-forwarded-for': '6.6.6.6' }))
    ).toBe('1.1.1.1');
    expect(getClientId(req({ 'x-real-ip': '2.2.2.2', 'x-forwarded-for': '6.6.6.6' }))).toBe(
      '2.2.2.2'
    );
  });

  it('falls back to the first x-forwarded-for entry, then "unknown"', () => {
    expect(getClientId(req({ 'x-forwarded-for': '3.3.3.3, 10.0.0.1' }))).toBe('3.3.3.3');
    expect(getClientId(req())).toBe('unknown');
  });
});

describe('checkRateLimit (in-memory fallback)', () => {
  it('allows up to the limit, then answers 429 with Retry-After', async () => {
    const r = req({ 'x-real-ip': '9.9.9.1' });
    for (let i = 0; i < 10; i++) {
      expect(await checkRateLimit(r, 'login')).toBeNull();
    }
    const blocked = await checkRateLimit(r, 'login');
    expect(blocked?.status).toBe(429);
    expect(Number(blocked?.headers.get('Retry-After'))).toBeGreaterThan(0);
  });

  it('limits per custom key, independent of the IP (distributed attack on one account)', async () => {
    const key = 'email:victim-a@example.com';
    for (let i = 0; i < 10; i++) {
      // every request from a different IP
      expect(await checkRateLimit(req({ 'x-real-ip': `7.7.7.${i}` }), 'loginEmail', key)).toBeNull();
    }
    const blocked = await checkRateLimit(req({ 'x-real-ip': '7.7.7.200' }), 'loginEmail', key);
    expect(blocked?.status).toBe(429);
  });

  it('does not let one account\'s attempts block another account', async () => {
    for (let i = 0; i < 10; i++) {
      await checkRateLimit(req(), 'loginEmail', 'email:b@example.com');
    }
    expect(await checkRateLimit(req(), 'loginEmail', 'email:c@example.com')).toBeNull();
  });
});

// The 429 line is the one place the rate limiter writes to the log, and the
// key it is limiting is a person: an IP address, an internal user id, or a
// normalised email address. The log keeps the tier and a short keyed tag so an
// operator can still see one key being hammered; it never keeps the key.
describe('checkRateLimit — what the 429 line may say', () => {
  const read = (spy: { mock: { calls: unknown[][] } }) =>
    spy.mock.calls.map((c) => c.map((a) => String(a)).join(' ')).join('\n');

  it('never logs the internal user id it is limiting', async () => {
    const spy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const key = 'bookings-get:usr_01HQ8Z9V7K';
    const r = req({ 'x-real-ip': '192.0.2.11' });
    for (let i = 0; i <= 20; i++) {
      await checkRateLimit(r, 'payment', key);
    }
    const out = read(spy as unknown as { mock: { calls: unknown[][] } });
    spy.mockRestore();

    expect(out).toContain('Rate limit exceeded');
    expect(out).toContain('payment:');
    expect(out).not.toContain('usr_01HQ8Z9V7K');
  });

  it('never logs the client IP it is limiting', async () => {
    const spy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const r = req({ 'x-real-ip': '192.0.2.12' });
    for (let i = 0; i <= 10; i++) {
      await checkRateLimit(r, 'login');
    }
    const out = read(spy as unknown as { mock: { calls: unknown[][] } });
    spy.mockRestore();

    expect(out).toContain('Rate limit exceeded');
    expect(out).not.toContain('192.0.2.12');
  });
});
