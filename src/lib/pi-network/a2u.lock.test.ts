// @vitest-environment node
//
// A2U sends need strictly increasing sequence numbers from one app wallet, and
// the in-process queue only serialises one server instance. These cases pin the
// database lock that makes two instances take turns, and the rule that a
// transaction timeout is an UNKNOWN send, never "nothing was sent" (PAY-10).
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const m = vi.hoisted(() => ({
  transaction: vi.fn(),
  executeRaw: vi.fn(),
  post: vi.fn(),
}));

vi.mock('@/lib/logger', () => ({ logger: { log: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
vi.mock('@/lib/db', () => ({
  prisma: { $transaction: m.transaction },
}));
vi.mock('axios', () => ({
  default: {
    post: m.post,
    isAxiosError: (e: unknown) => Boolean((e as { isAxiosError?: boolean } | null)?.isAxiosError),
  },
}));
vi.mock('@stellar/stellar-sdk', () => {
  class Server {
    loadAccount() {return Promise.resolve({});}
    fetchBaseFee() {return Promise.resolve(100);}
    fetchTimebounds() {return Promise.resolve({});}
    submitTransaction() {return Promise.resolve({ hash: 'tx' });}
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
    Keypair: { fromSecret: () => ({ publicKey: () => 'GAPPWALLET' }) },
    TransactionBuilder,
    Operation: { payment: () => ({}) },
    Asset: { native: () => ({}) },
    Memo: { text: () => ({}) },
  };
});

import { A2UPostSubmitError, sendA2UPayment } from '@/lib/pi-network/a2u';

const params = { uid: 'some-uid', amount: 0.01, memo: 'refund C1' };

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv('PI_SANDBOX', 'true');
  vi.stubEnv('PI_API_KEY', 'key');
  vi.stubEnv('PI_TESTNET_WALLET_SEED', `S${'A'.repeat(55)}`);
  m.executeRaw.mockResolvedValue(undefined);
  // The send body reaches Pi first; failing there keeps these cases about the
  // lock rather than about a transfer.
  m.post.mockRejectedValue(new Error('socket hang up'));
  m.transaction.mockImplementation(async (fn: (tx: unknown) => unknown) =>
    fn({ $executeRaw: m.executeRaw })
  );
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('sendA2UPayment — the database lock', () => {
  it('takes a database lock around every send', async () => {
    await sendA2UPayment(params).catch(() => undefined);

    expect(m.transaction).toHaveBeenCalledTimes(1);
    const opts = m.transaction.mock.calls[0][1] as { maxWait?: number; timeout?: number };
    expect(opts).toEqual({ maxWait: 30_000, timeout: 120_000 });

    expect(m.executeRaw).toHaveBeenCalledTimes(1);
    const sql = (m.executeRaw.mock.calls[0][0] as TemplateStringsArray).join('?');
    expect(sql).toContain('pg_advisory_xact_lock');
    expect(sql).toContain('va-a2u-send');

    // The send itself ran inside the lock, not beside it.
    expect(m.post).toHaveBeenCalledTimes(1);
  });

  it('starts the second of two concurrent sends only after the first resolves', async () => {
    let releaseFirst: () => void = () => undefined;
    const firstHeld = new Promise<void>((resolve) => {
      releaseFirst = resolve;
    });
    let calls = 0;
    m.transaction.mockImplementation(async (fn: (tx: unknown) => unknown) => {
      calls += 1;
      if (calls === 1) {await firstHeld;}
      return fn({ $executeRaw: m.executeRaw });
    });

    const first = sendA2UPayment(params).catch(() => 'first');
    const second = sendA2UPayment(params).catch(() => 'second');

    await new Promise((resolve) => setTimeout(resolve, 20));
    // The second send waits its turn: one transaction, and therefore one lock.
    expect(m.transaction).toHaveBeenCalledTimes(1);

    releaseFirst();
    await Promise.all([first, second]);
    expect(m.transaction).toHaveBeenCalledTimes(2);
    expect(m.post).toHaveBeenCalledTimes(2);
  });

  it('reports a transaction timeout as an unknown send, never as not sent', async () => {
    const timeout = Object.assign(new Error('Transaction already closed: timeout'), { code: 'P2028' });
    m.transaction.mockRejectedValue(timeout);

    const err = await sendA2UPayment(params).catch((e: unknown) => e);

    expect(err).toBeInstanceOf(A2UPostSubmitError);
    // No txid is known, so the caller must treat the send as unproven.
    expect((err as A2UPostSubmitError).txid).toBe('');
  });

  it('a misconfigured send still fails on its own error, before any transaction', async () => {
    vi.stubEnv('PI_API_KEY', '');

    await expect(sendA2UPayment(params)).rejects.toThrow('PI_API_KEY');
    expect(m.transaction).not.toHaveBeenCalled();
  });
});
