// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { collectEnvIssues, validateEnv } from '@/lib/config/validate-env';

const silent = { warn: () => undefined, error: () => undefined };

const goodProd = {
  APP_ENV: 'production',
  DATABASE_URL: 'postgres://x',
  NEXTAUTH_SECRET: 'x'.repeat(40),
  NEXTAUTH_URL: 'https://va.pi',
  NEXT_PUBLIC_APP_URL: 'https://va.pi',
  PI_API_KEY: 'k',
  PI_SECRET_KEY: 's',
  NEXT_PUBLIC_PI_APP_ID: 'app',
  PI_MAINNET_WALLET_SEED: 'S'.padEnd(56, 'A'),
  CRON_SECRET: 'c',
  PI_PER_USD: '3.14',
};

const without = (key: string) => {
  const e: Record<string, string | undefined> = { ...goodProd };
  delete e[key];
  return e;
};

describe('validateEnv (APP_ENV=production)', () => {
  it('accepts a complete production config', () => {
    expect(() => validateEnv(goodProd, silent)).not.toThrow();
  });

  it.each([
    'PI_API_KEY',
    'PI_MAINNET_WALLET_SEED',
    'DATABASE_URL',
    'NEXTAUTH_SECRET',
    'NEXTAUTH_URL',
    'CRON_SECRET',
    'PI_PER_USD',
  ])('refuses to start without %s', (key) => {
    expect(() => validateEnv(without(key), silent)).toThrow(/Invalid production configuration/);
  });

  it('does not require an app id', () => {
    // PI-11: nothing reads NEXT_PUBLIC_PI_APP_ID.
    expect(() => validateEnv(without('NEXT_PUBLIC_PI_APP_ID'), silent)).not.toThrow();
  });

  it('does not require the webhook secret while the webhook is off', () => {
    // PI-5: nothing points Pi at our webhook URL, so a mainnet boot must not
    // fail over a secret only that handler uses.
    expect(() => validateEnv(without('PI_SECRET_KEY'), silent)).not.toThrow();
    expect(collectEnvIssues(without('PI_SECRET_KEY'))).toEqual([]);
  });

  it('requires the webhook secret once the webhook is switched on', () => {
    const issues = collectEnvIssues({ ...without('PI_SECRET_KEY'), PI_WEBHOOK_ENABLED: 'true' });
    expect(issues.some((i) => i.message.includes('PI_SECRET_KEY'))).toBe(true);
    expect(() =>
      validateEnv({ ...without('PI_SECRET_KEY'), PI_WEBHOOK_ENABLED: 'true' }, silent)
    ).toThrow(/Invalid production configuration/);
  });

  it('accepts the webhook switched on when the secret is present', () => {
    expect(() => validateEnv({ ...goodProd, PI_WEBHOOK_ENABLED: 'true' }, silent)).not.toThrow();
  });

  it('refuses sandbox mode', () => {
    expect(() => validateEnv({ ...goodProd, PI_SANDBOX: 'true' }, silent)).toThrow();
    expect(() => validateEnv({ ...goodProd, NEXT_PUBLIC_PI_SANDBOX: 'true' }, silent)).toThrow();
  });

  it('refuses a testnet seed on a production deployment', () => {
    expect(() => validateEnv({ ...goodProd, PI_TESTNET_WALLET_SEED: 'S...' }, silent)).toThrow();
  });

  it('requires a conversion rate for EVERY active currency', () => {
    expect(() => validateEnv({ ...goodProd, ACTIVE_CURRENCIES: 'USD,EUR' }, silent)).toThrow(/PI_PER_EUR/);
    expect(() =>
      validateEnv({ ...goodProd, ACTIVE_CURRENCIES: 'USD,EUR', PI_PER_EUR: '3.4' }, silent)
    ).not.toThrow();
  });

  it('rejects a non-numeric or non-positive rate', () => {
    expect(() => validateEnv({ ...goodProd, PI_PER_USD: 'abc' }, silent)).toThrow();
    expect(() => validateEnv({ ...goodProd, PI_PER_USD: '0' }, silent)).toThrow();
  });

  it('rejects a weak secret and a non-https auth URL', () => {
    expect(() => validateEnv({ ...goodProd, NEXTAUTH_SECRET: 'short' }, silent)).toThrow();
    expect(() => validateEnv({ ...goodProd, NEXTAUTH_URL: 'http://va.pi' }, silent)).toThrow();
  });
});

describe('validateEnv (not production)', () => {
  it('only warns, so a Testnet deployment keeps working', () => {
    const issues = collectEnvIssues({ PI_SANDBOX: 'true' });
    expect(issues.length).toBeGreaterThan(0);
    expect(issues.every((i) => i.level === 'warning')).toBe(true);
    expect(() => validateEnv({ PI_SANDBOX: 'true' }, silent)).not.toThrow();
  });
});
