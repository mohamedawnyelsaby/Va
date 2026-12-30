// @vitest-environment node
//
// PI-11: the Pi API host was a hardcoded literal, so the variable meant to
// configure it (NEXT_PUBLIC_PI_NETWORK_API_URL) did nothing. It reads the
// environment now, and the default is the same literal as before - an unset
// variable behaves exactly as it always did.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const m = vi.hoisted(() => ({ axios: vi.fn() }));

vi.mock('axios', () => ({ default: m.axios }));

beforeEach(() => {
  vi.resetModules();
  m.axios.mockResolvedValue({ data: { identifier: 'pay_1' } });
  vi.stubEnv('PI_API_KEY', 'key');
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const requestedUrls = () => m.axios.mock.calls.map((call) => String(call[0]?.url ?? ''));

describe('the Pi API base URL', () => {
  it('comes from the environment when it is set', async () => {
    vi.stubEnv('NEXT_PUBLIC_PI_NETWORK_API_URL', 'https://api.example.test');
    const api = await import('@/lib/pi-network/platform-api');
    await api.getPayment('pay_1');

    expect(requestedUrls().length).toBeGreaterThan(0);
    for (const url of requestedUrls()) {
      expect(url.startsWith('https://api.example.test')).toBe(true);
    }
  });

  it('falls back to the production host when it is unset', async () => {
    vi.stubEnv('NEXT_PUBLIC_PI_NETWORK_API_URL', '');
    const api = await import('@/lib/pi-network/platform-api');
    await api.getPayment('pay_1');

    expect(requestedUrls().length).toBeGreaterThan(0);
    for (const url of requestedUrls()) {
      expect(url.startsWith('https://api.minepi.com')).toBe(true);
    }
  });
});
