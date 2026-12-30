import { describe, it, expect, afterEach, vi } from 'vitest';
import { A2UPostSubmitError, getA2UNetworkConfig, sendA2UPayment } from '@/lib/pi-network/a2u';

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('a2u network selection', () => {
  it('uses testnet + its own seed variable when PI_SANDBOX is true', () => {
    vi.stubEnv('PI_SANDBOX', 'true');
    const cfg = getA2UNetworkConfig();
    expect(cfg.network).toBe('testnet');
    expect(cfg.passphrase).toBe('Pi Testnet');
    expect(cfg.horizonUrl).toBe('https://api.testnet.minepi.com');
    expect(cfg.seedEnvName).toBe('PI_TESTNET_WALLET_SEED');
  });

  it('uses mainnet + its own, different seed variable otherwise', () => {
    vi.stubEnv('PI_SANDBOX', 'false');
    const cfg = getA2UNetworkConfig();
    expect(cfg.network).toBe('mainnet');
    expect(cfg.passphrase).toBe('Pi Network');
    expect(cfg.horizonUrl).toBe('https://api.mainnet.minepi.com');
    expect(cfg.seedEnvName).toBe('PI_MAINNET_WALLET_SEED');
  });
});

describe('a2u refuses to run when misconfigured (before any network call)', () => {
  const params = { uid: 'some-uid', amount: 0.01, memo: 'test' };

  it('refuses without PI_API_KEY', async () => {
    vi.stubEnv('PI_SANDBOX', 'true');
    vi.stubEnv('PI_API_KEY', '');
    await expect(sendA2UPayment(params)).rejects.toThrow('PI_API_KEY');
  });

  it('refuses on testnet when the testnet seed is missing', async () => {
    vi.stubEnv('PI_SANDBOX', 'true');
    vi.stubEnv('PI_API_KEY', 'key');
    vi.stubEnv('PI_TESTNET_WALLET_SEED', '');
    await expect(sendA2UPayment(params)).rejects.toThrow('PI_TESTNET_WALLET_SEED');
  });

  it('on mainnet ignores the testnet seed entirely and refuses', async () => {
    vi.stubEnv('PI_SANDBOX', 'false');
    vi.stubEnv('PI_API_KEY', 'key');
    vi.stubEnv('PI_TESTNET_WALLET_SEED', 'SABCDEFGHIJKLMNOPQRSTUVWXYZ234567ABCDEFGHIJKLMNOPQRSTUV');
    vi.stubEnv('PI_MAINNET_WALLET_SEED', '');
    await expect(sendA2UPayment(params)).rejects.toThrow('PI_MAINNET_WALLET_SEED');
  });

  it('never echoes a bad seed value in its error', async () => {
    const badSeed = 'S-this-is-not-a-real-seed-and-must-not-leak';
    vi.stubEnv('PI_SANDBOX', 'true');
    vi.stubEnv('PI_API_KEY', 'key');
    vi.stubEnv('PI_TESTNET_WALLET_SEED', badSeed);
    const err = await sendA2UPayment(params).catch((e: Error) => e);
    expect(err).toBeInstanceOf(Error);
    expect((err as Error).message).not.toContain(badSeed);
    expect((err as Error).message).toContain('not a valid secret seed');
  });

  it('rejects nonsense amounts', async () => {
    vi.stubEnv('PI_SANDBOX', 'true');
    vi.stubEnv('PI_API_KEY', 'key');
    vi.stubEnv('PI_TESTNET_WALLET_SEED', 'x');
    await expect(sendA2UPayment({ ...params, amount: -5 })).rejects.toThrow('Invalid amount');
    await expect(sendA2UPayment({ ...params, amount: Number.NaN })).rejects.toThrow('Invalid amount');
  });
});

// ── submit failures ────────────────────────────────────────────────────────
// A submit that fails after the transaction was handed to the network cannot
// be told apart from one that went through: a timeout, a reset or a 5xx all
// look the same. The caller must keep its refund claim in that case, so this
// module must never report "nothing was transferred" and must never cancel the
// Pi payment on the assumption that nothing moved.
// The send now takes a database advisory lock, so the Prisma client has to be
// constructible and its transaction has to run the body: a literal pass-through
// with no connection behind it.
const db = vi.hoisted(() => ({ executeRaw: vi.fn() }));
vi.mock('@/lib/db', () => ({
  prisma: {
    $transaction: (fn: (tx: unknown) => unknown) => fn({ $executeRaw: db.executeRaw }),
  },
}));

const net = vi.hoisted(() => ({
  post: vi.fn(),
  submit: vi.fn(),
  loadAccount: vi.fn(),
}));

vi.mock('axios', () => ({
  default: {
    post: net.post,
    isAxiosError: (e: unknown) => Boolean((e as { isAxiosError?: boolean } | null)?.isAxiosError),
  },
}));

vi.mock('@stellar/stellar-sdk', () => {
  class Server {
    loadAccount(...args: unknown[]) {return net.loadAccount(...args);}
    fetchBaseFee() {return Promise.resolve(100);}
    fetchTimebounds() {return Promise.resolve({});}
    submitTransaction(...args: unknown[]) {return net.submit(...args);}
  }
  class TransactionBuilder {
    addOperation() {return this;}
    addMemo() {return this;}
    build() {return {
  TX_MAX_WAIT_MS: 10_000,
  TX_TIMEOUT_MS: 15_000, sign: () => undefined };}
  }
  return {
    Horizon: { Server },
    Keypair: {
      fromSecret: (secret: string) => {
        if (!/^S[A-Z2-7]{55}$/.test(secret)) {throw new Error('invalid secret');}
        return { publicKey: () => 'GAPPWALLET' };
      },
    },
    TransactionBuilder,
    Operation: { payment: () => ({}) },
    Asset: { native: () => ({}) },
    Memo: { text: () => ({}) },
  };
});

describe('a2u submit failures', () => {
  const params = { uid: 'some-uid', amount: 0.01, memo: 'refund' };
  const setup = () => {
    vi.stubEnv('PI_SANDBOX', 'true');
    vi.stubEnv('PI_API_KEY', 'key');
    vi.stubEnv('PI_TESTNET_WALLET_SEED', `S${'A'.repeat(55)}`);
    net.post.mockReset();
    net.post.mockResolvedValue({ data: { identifier: 'pi-pay-1', to_address: 'GDEST' } });
    net.submit.mockReset();
    net.loadAccount.mockReset();
    net.loadAccount.mockResolvedValue({});
  };
  const cancelled = () => net.post.mock.calls.some((c) => String(c[0]).endsWith('/cancel'));

  it('an ambiguous submit keeps the money claim: A2UPostSubmitError, no cancel', async () => {
    setup();
    net.submit.mockRejectedValue(new Error('timeout of 20000ms exceeded'));

    const err = await sendA2UPayment(params).catch((e: Error) => e);
    expect(err).toBeInstanceOf(A2UPostSubmitError);
    expect((err as A2UPostSubmitError).identifier).toBe('pi-pay-1');
    expect(cancelled()).toBe(false);
  });

  it('a submit that returns without a txid is treated the same way, not as a clean failure', async () => {
    setup();
    net.submit.mockResolvedValue({});

    const err = await sendA2UPayment(params).catch((e: Error) => e);
    expect(err).toBeInstanceOf(A2UPostSubmitError);
    expect(cancelled()).toBe(false);
  });

  it('a failure BEFORE the submit is still a clean failure: plain error and the Pi payment is cancelled', async () => {
    setup();
    net.loadAccount.mockRejectedValue(new Error('horizon unreachable'));

    const err = await sendA2UPayment(params).catch((e: Error) => e);
    expect(err).not.toBeInstanceOf(A2UPostSubmitError);
    expect((err as Error).message).toContain('Blockchain submission failed');
    expect(cancelled()).toBe(true);
  });
});

// ── what a provider failure may say ────────────────────────────────────────
// Pi answers a rejected payment with a body that names the recipient. The log
// keeps the status and Pi's error code so the failure is actionable; it does
// not keep the body.
describe('a2u provider failures in the log', () => {
  const params = { uid: 'pi_uid_secret_123', amount: 0.01, memo: 'refund' };

  const setup = () => {
    vi.stubEnv('PI_SANDBOX', 'true');
    vi.stubEnv('PI_API_KEY', 'key');
    vi.stubEnv('PI_TESTNET_WALLET_SEED', `S${'A'.repeat(55)}`);
    net.post.mockReset();
  };

  it('logs the status and the error code, never the response body', async () => {
    setup();
    net.post.mockRejectedValue(
      Object.assign(new Error('Request failed with status code 400'), {
        isAxiosError: true,
        response: {
          status: 400,
          data: { error: 'user_not_found', detail: 'user 5551234567@pi.network has no wallet' },
        },
      })
    );

    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await sendA2UPayment(params).catch(() => undefined);
    const logged = spy.mock.calls.map((c) => c.map((a) => String(a)).join(' ')).join('\n');
    spy.mockRestore();

    expect(logged).toContain('status=400');
    expect(logged).toContain('user_not_found');
    expect(logged).not.toContain('5551234567@pi.network');
  });

  it('logs only the error name when the failure did not come from a provider response', async () => {
    setup();
    net.post.mockRejectedValue(new Error('socket hang up'));

    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await sendA2UPayment(params).catch(() => undefined);
    const logged = spy.mock.calls.map((c) => c.map((a) => String(a)).join(' ')).join('\n');
    spy.mockRestore();

    expect(logged).toContain('code=Error');
    expect(logged).not.toContain('socket hang up');
  });
});
