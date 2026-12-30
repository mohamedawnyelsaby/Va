// src/lib/pi-network/a2u.ts
//
// App-to-User (A2U) payments: the app sends Pi from its own app wallet to a
// user. Implemented per Pi's official integration guide
// (https://github.com/pi-apps/pi-sdk-integration-guide):
//
//   1. POST /v2/payments { payment: {...} } -> { identifier, to_address, ... }
//   2. load the app wallet account  (fresh every time, never cached)
//   3. build a payment tx, memo = payment identifier
//   4. sign with the app wallet's secret seed
//   5. submit to the Pi blockchain  -> txid
//   6. POST /v2/payments/{id}/complete { txid }
//
// SAFETY DESIGN
// - Network is decided by PI_SANDBOX, and each network reads its OWN seed
//   env var (PI_TESTNET_WALLET_SEED / PI_MAINNET_WALLET_SEED). A testnet
//   deployment can never touch a mainnet seed, and vice versa. If the seed
//   for the active network is missing, this refuses to run.
// - No automatic retry on payment creation: a retried POST could create a
//   second payment, and Pi explicitly warns about double payments.
// - One A2U at a time per server instance (the blockchain needs strictly
//   increasing sequence numbers for the app wallet). Concurrent calls queue.
// - If anything fails AFTER the Pi payment was created but BEFORE a
//   transaction was submitted, the Pi payment is cancelled so it doesn't
//   sit open and block the next one.
// - The secret seed is read from the environment only and is never logged.

import axios from 'axios';
import * as StellarSdk from '@stellar/stellar-sdk';
import { logger } from '@/lib/logger';
import { prisma } from '@/lib/db';

const PI_API_URL = 'https://api.minepi.com';
const REQUEST_TIMEOUT_MS = 20_000;

export interface A2UNetworkConfig {
  network: 'testnet' | 'mainnet';
  horizonUrl: string;
  passphrase: string;
  seedEnvName: 'PI_TESTNET_WALLET_SEED' | 'PI_MAINNET_WALLET_SEED';
}

export function getA2UNetworkConfig(): A2UNetworkConfig {
  if (process.env.PI_SANDBOX === 'true') {
    return {
      network: 'testnet',
      horizonUrl: 'https://api.testnet.minepi.com',
      passphrase: 'Pi Testnet',
      seedEnvName: 'PI_TESTNET_WALLET_SEED',
    };
  }
  return {
    network: 'mainnet',
    horizonUrl: 'https://api.mainnet.minepi.com',
    passphrase: 'Pi Network',
    seedEnvName: 'PI_MAINNET_WALLET_SEED',
  };
}

/**
 * Thrown when the Pi may have moved on-chain: either the submit returned and
 * the local close afterwards failed, or the submit itself failed in a way that
 * cannot be told apart from success (timeout, reset, 5xx, no txid). Callers
 * must NOT retry or release any lock; a human checks Pi and closes by hand.
 */
export class A2UPostSubmitError extends Error {
  constructor(message: string, public readonly identifier: string, public readonly txid: string) {
    super(message);
    this.name = 'A2UPostSubmitError';
  }
}

export interface SendA2UParams {
  /** The recipient's Pi user uid (what Pi's auth returns; stored as User.piWalletId). */
  uid: string;
  /** Amount of Pi to send. */
  amount: number;
  /** Shown to the user in their wallet. */
  memo: string;
  metadata?: Record<string, unknown>;
}

export interface SendA2UResult {
  identifier: string;
  txid: string;
  network: 'testnet' | 'mainnet';
}

// ---- one-at-a-time queue ----------------------------------------------
let queue: Promise<unknown> = Promise.resolve();
function runExclusive<T>(fn: () => Promise<T>): Promise<T> {
  const next = queue.then(fn, fn);
  // keep the chain alive regardless of success/failure
  queue = next.catch(() => undefined);
  return next;
}

function piHeaders(apiKey: string) {
  return { Authorization: `Key ${apiKey}`, 'Content-Type': 'application/json' };
}

/**
 * What a failed Pi or Stellar call may put in the log: the HTTP status and the
 * provider's own error code. Never the response body: it can name the
 * recipient (a uid, a wallet address) and it is not ours to keep.
 */
function providerFailure(err: unknown): string {
  if (!axios.isAxiosError(err)) {
    return `code=${err instanceof Error ? err.name : 'unknown'}`;
  }
  const status = err.response?.status ?? 'no-status';
  const data = err.response?.data as { error?: unknown; code?: unknown } | undefined;
  const providerCode =
    typeof data?.error === 'string' ? data.error : typeof data?.code === 'string' ? data.code : 'unknown';
  return `status=${status} code=${providerCode.slice(0, 40)}`;
}

async function cancelPiPayment(apiKey: string, identifier: string): Promise<void> {
  try {
    await axios.post(`${PI_API_URL}/v2/payments/${identifier}/cancel`, {}, {
      headers: piHeaders(apiKey),
      timeout: REQUEST_TIMEOUT_MS,
    });
    logger.log(`[a2u] cancelled un-submitted Pi payment ${identifier}`);
  } catch (err) {
    logger.error(`[a2u] FAILED to cancel Pi payment ${identifier} — it may need manual cancellation:`, err instanceof Error ? err.message : err);
  }
}

/**
 * The app wallet's sequence numbers are only strictly increasing if one send
 * runs at a time across EVERY instance, so the in-process queue is not enough:
 * two refunds landing on two instances read the same sequence and the second
 * fails with tx_bad_seq, which cannot be told apart from "money may have moved".
 * A database advisory lock held for the whole send is what serialises them.
 *
 * Cost, on the record: the transaction holds one pooled connection for as long
 * as the send runs, up to the timeout below.
 */
const A2U_TRANSACTION_OPTIONS = { maxWait: 30_000, timeout: 120_000 };

/** Prisma's interactive-transaction and pool timeouts. */
function isTransactionTimeout(err: unknown): boolean {
  const code = (err as { code?: unknown } | null)?.code;
  return code === 'P2028' || code === 'P2024';
}

export function sendA2UPayment(params: SendA2UParams): Promise<SendA2UResult> {
  return runExclusive(async () => {
    const prepared = prepareA2U(params);
    try {
      return await prisma.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('va-a2u-send'))`;
        return doSendA2UPayment(params, prepared);
      }, A2U_TRANSACTION_OPTIONS);
    } catch (err) {
      // A lock or transaction timeout can land while the send is in flight, so
      // it is never reported as "nothing was sent": it becomes the same unknown
      // result as a submit that cannot be told apart from success, and a human
      // checks Pi before anyone retries.
      if (isTransactionTimeout(err)) {
        throw new A2UPostSubmitError(
          'The A2U send did not finish inside its database transaction window. Check Pi for this payment before retrying.',
          'unknown',
          ''
        );
      }
      throw err;
    }
  });
}

interface PreparedA2U {
  cfg: A2UNetworkConfig;
  apiKey: string;
  keypair: StellarSdk.Keypair;
}

/**
 * Every cheap refusal happens here, before the database lock is taken: a
 * misconfigured send must still fail with its own error, without waiting on a
 * connection it does not need.
 */
function prepareA2U(params: SendA2UParams): PreparedA2U {
  const cfg = getA2UNetworkConfig();

  const apiKey = process.env.PI_API_KEY;
  if (!apiKey) {throw new Error('PI_API_KEY not configured');}

  const seed = process.env[cfg.seedEnvName];
  if (!seed) {
    throw new Error(`${cfg.seedEnvName} is not configured — A2U payments are disabled on ${cfg.network}.`);
  }

  if (!params.uid || typeof params.uid !== 'string') {throw new Error('Invalid recipient uid');}
  if (!Number.isFinite(params.amount) || params.amount <= 0) {throw new Error('Invalid amount');}
  if (!params.memo || params.memo.length > 100) {throw new Error('Invalid memo');}

  let keypair: StellarSdk.Keypair;
  try {
    keypair = StellarSdk.Keypair.fromSecret(seed);
  } catch {
    // Deliberately vague: never echo anything about the seed value.
    throw new Error(`${cfg.seedEnvName} is not a valid secret seed.`);
  }

  return { cfg, apiKey, keypair };
}

async function doSendA2UPayment(params: SendA2UParams, prepared: PreparedA2U): Promise<SendA2UResult> {
  const { cfg, apiKey, keypair } = prepared;

  // 1. Create the payment on Pi's side (NO automatic retry — see header).
  let identifier: string;
  let recipient: string;
  try {
    // Pi's API requires the fields wrapped in a top-level `payment` object
    // (this is what the official pi-nodejs SDK sends). Without the wrapper Pi
    // sees no uid and answers 404 user_not_found.
    const res = await axios.post<{ identifier: string; to_address?: string; recipient?: string }>(
      `${PI_API_URL}/v2/payments`,
      { payment: { amount: params.amount, memo: params.memo, metadata: params.metadata ?? {}, uid: params.uid } },
      { headers: piHeaders(apiKey), timeout: REQUEST_TIMEOUT_MS }
    );
    identifier = res.data.identifier;
    // The payment object Pi returns names the destination wallet `to_address`.
    recipient = res.data.to_address ?? res.data.recipient ?? '';
    if (!identifier || !recipient) {throw new Error('Pi did not return identifier/to_address');}
  } catch (err) {
    const detail = axios.isAxiosError(err)
      ? `${err.response?.status ?? ''} ${JSON.stringify(err.response?.data ?? err.message)}`
      : err instanceof Error ? err.message : String(err);
    logger.error('[a2u] create payment failed:', providerFailure(err));
    throw new Error(`Could not create the A2U payment on Pi: ${detail}`);
  }

  // 2-5. Build, sign and submit the blockchain transaction.
  let txid = '';
  // Set immediately before submitTransaction. Everything before it is provably
  // off-chain; everything from it on may be on chain, whatever the error says.
  let submitAttempted = false;
  try {
    const server = new StellarSdk.Horizon.Server(cfg.horizonUrl);
    const account = await server.loadAccount(keypair.publicKey()); // fresh every time
    const baseFee = await server.fetchBaseFee();
    const timebounds = await server.fetchTimebounds(180);

    const tx = new StellarSdk.TransactionBuilder(account, {
      fee: String(baseFee),
      networkPassphrase: cfg.passphrase,
      timebounds,
    })
      .addOperation(
        StellarSdk.Operation.payment({
          destination: recipient,
          asset: StellarSdk.Asset.native(),
          // Stellar wants a plain decimal with at most 7 places. toString() can
          // emit exponent form (1e-7) or float noise (0.30000000000000004).
          amount: params.amount.toFixed(7),
        })
      )
      .addMemo(StellarSdk.Memo.text(identifier)) // Pi requires the payment id as memo
      .build();

    tx.sign(keypair);
    submitAttempted = true;
    const submitted = await server.submitTransaction(tx);
    txid = (submitted as { id?: string; hash?: string }).id ?? (submitted as { hash?: string }).hash ?? '';
    if (!txid) {throw new Error('Blockchain did not return a transaction id');}
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    if (!submitAttempted) {
      // Nothing was broadcast, so the Pi payment is safe to cancel and the
      // caller may safely retry.
      logger.error(`[a2u] blockchain submit never started for ${identifier}:`, providerFailure(err));
      await cancelPiPayment(apiKey, identifier);
      throw new Error(`Blockchain submission failed: ${detail}`);
    }
    // The submit was attempted. A timeout, a reset, a 502, or a submit that
    // returned without a transaction id all look identical from here, and any
    // of them can mean the Pi are already on chain. Do NOT cancel the Pi
    // payment and do NOT tell the caller nothing moved: the caller keeps its
    // claim and a human checks Pi before anything is retried.
    logger.error(`[a2u] AMBIGUOUS submit for ${identifier} (txid ${txid || 'unknown'}):`, providerFailure(err));
    throw new A2UPostSubmitError(
      `Pi payment ${identifier} was submitted but its result is unknown (${detail}). Check Pi before retrying.`,
      identifier,
      txid
    );
  }

  // 6. Tell Pi it's done. The money has ALREADY moved at this point, so a
  // failure here must be loud and must carry the txid so it can be completed
  // by hand — never silently swallowed, never cancelled.
  try {
    await axios.post(
      `${PI_API_URL}/v2/payments/${identifier}/complete`,
      { txid },
      { headers: piHeaders(apiKey), timeout: REQUEST_TIMEOUT_MS }
    );
  } catch (err) {
    const detail = axios.isAxiosError(err)
      ? `${err.response?.status ?? ''} ${JSON.stringify(err.response?.data ?? err.message)}`
      : err instanceof Error ? err.message : String(err);
    logger.error(`[a2u] SENT but /complete failed. identifier=${identifier} txid=${txid}:`, providerFailure(err));
    throw new A2UPostSubmitError(
      `Pi was sent (txid ${txid}, payment ${identifier}) but marking it complete failed: ${detail}`,
      identifier,
      txid
    );
  }

  logger.log(`[a2u] ✅ ${cfg.network} payment ${identifier} complete, txid ${txid}`);
  return { identifier, txid, network: cfg.network };
}
