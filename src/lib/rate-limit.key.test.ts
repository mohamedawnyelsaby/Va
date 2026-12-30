// @vitest-environment node
//
// The rate-limit key trusted x-real-ip and the FIRST x-forwarded-for entry, and
// both are client-controlled on a host that appends rather than overwrites. One
// request with a random header per attempt got a fresh bucket every time, which
// is not a limit at all (SEC-M4).
import { describe, it, expect, afterEach } from 'vitest';
import { getClientId } from '@/lib/rate-limit';

const req = (headers: Record<string, string>) => new Request('http://localhost/api/x', { headers });

afterEach(() => {
  delete process.env.VERCEL;
});

describe('the rate-limit key cannot be chosen by the client', () => {
  it('ignores a spoofed x-real-ip off Vercel', () => {
    delete process.env.VERCEL;

    const key = getClientId(req({ 'x-real-ip': '1.2.3.4', 'x-forwarded-for': '9.9.9.9, 5.5.5.5' }));

    expect(key).toBe('5.5.5.5');
  });

  it('trusts the platform header on Vercel', () => {
    process.env.VERCEL = '1';

    const key = getClientId(req({ 'x-vercel-forwarded-for': '7.7.7.7', 'x-forwarded-for': '9.9.9.9, 5.5.5.5' }));

    expect(key).toBe('7.7.7.7');
  });

  it('falls back to a shared key when there is no forwarding header at all', () => {
    delete process.env.VERCEL;

    expect(getClientId(req({}))).toBe('unknown');
  });
});
