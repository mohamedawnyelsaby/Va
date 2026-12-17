// @vitest-environment node
import { describe, it, expect } from 'vitest';
import {
  hostPiNetwork,
  isPiTestnetDeployment,
  isProductionDeployment,
  productionSignals,
} from '@/lib/security/deployment';

describe('isProductionDeployment', () => {
  it('is false for a plain local environment', () => {
    expect(isProductionDeployment({ NODE_ENV: 'development' })).toBe(false);
    expect(productionSignals({ NODE_ENV: 'development' })).toEqual([]);
  });

  it.each([
    [{ NODE_ENV: 'production' }, 'NODE_ENV=production'],
    [{ APP_ENV: 'production' }, 'APP_ENV=production'],
    [{ VERCEL_ENV: 'production' }, 'VERCEL_ENV=production'],
    [{ RAILWAY_ENVIRONMENT: 'production' }, 'RAILWAY_ENVIRONMENT=production'],
    [{ RAILWAY_ENVIRONMENT_NAME: 'production' }, 'RAILWAY_ENVIRONMENT=production'],
  ])('is true from %o alone, so no single value has to be right', (env, signal) => {
    expect(isProductionDeployment(env)).toBe(true);
    expect(productionSignals(env)).toContain(signal);
  });

  it('collects every signal that is present', () => {
    expect(
      productionSignals({ NODE_ENV: 'production', APP_ENV: 'production', VERCEL_ENV: 'production' })
    ).toEqual(['NODE_ENV=production', 'APP_ENV=production', 'VERCEL_ENV=production']);
  });

  it('does not treat a preview or staging deployment as production', () => {
    expect(isProductionDeployment({ NODE_ENV: 'production', VERCEL_ENV: 'preview' })).toBe(true);
    // ...but a preview build is still not a development one. Only the absence
    // of every production signal counts as development:
    expect(isProductionDeployment({ VERCEL_ENV: 'preview', RAILWAY_ENVIRONMENT: 'staging' })).toBe(
      false
    );
  });
});

describe('hostPiNetwork', () => {
  it('knows the two registered hosts and nothing else', () => {
    expect(hostPiNetwork('va-pied.vercel.app')).toBe('testnet');
    expect(hostPiNetwork('VA-PIED.vercel.app:443')).toBe('testnet');
    expect(hostPiNetwork('va-mainnet.vercel.app')).toBe('mainnet');
    expect(hostPiNetwork('va-pied.vercel.app.evil.example')).toBeNull();
    expect(hostPiNetwork('localhost:3000')).toBeNull();
    expect(hostPiNetwork(null)).toBeNull();
    expect(hostPiNetwork('')).toBeNull();
  });
});

describe('isPiTestnetDeployment', () => {
  const testnet = { PI_SANDBOX: 'true', NEXT_PUBLIC_PI_SANDBOX: 'true' };
  const HOST = 'va-pied.vercel.app';

  it('needs both sandbox flags AND the testnet host', () => {
    expect(isPiTestnetDeployment(testnet, HOST)).toBe(true);
    expect(isPiTestnetDeployment({ PI_SANDBOX: 'true' }, HOST)).toBe(false);
    expect(isPiTestnetDeployment({ NEXT_PUBLIC_PI_SANDBOX: 'true' }, HOST)).toBe(false);
    expect(isPiTestnetDeployment(testnet, 'va-mainnet.vercel.app')).toBe(false);
    expect(isPiTestnetDeployment(testnet, 'localhost:3000')).toBe(false);
    expect(isPiTestnetDeployment(testnet, null)).toBe(false);
    expect(isPiTestnetDeployment({}, null)).toBe(false);
  });

  it('does not depend on APP_ENV, which cannot be read off a running deployment', () => {
    expect(isPiTestnetDeployment({ ...testnet, APP_ENV: 'production' }, HOST)).toBe(true);
  });
});
