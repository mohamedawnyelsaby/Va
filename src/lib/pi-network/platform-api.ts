// ============================================
// PI NETWORK PLATFORM API - PRODUCTION READY
// Complete server-side Pi Platform integration
// ============================================
// Path: src/lib/pi-network/platform-api.ts
// ============================================

import crypto from 'crypto';
import axios, { AxiosError, AxiosRequestConfig } from 'axios';

// ============================================
// CONFIGURATION
// ============================================

import { logger } from '@/lib/logger';
import { safeError } from '@/lib/log-redact';
// Both Testnet and Mainnet Pi apps use the same Platform API base path —
// the distinction is made by which PI_API_KEY/PI_SECRET_KEY you use (tied
// to how the app is registered in the Pi Developer Portal), not by URL.
// Confirmed against https://github.com/pi-apps/pi-platform-docs.
const PI_API_URL = 'https://api.minepi.com';

const PI_API_KEY = process.env.PI_API_KEY;
const PI_SECRET = process.env.PI_SECRET_KEY;

const MAX_RETRIES = 3;
const RETRY_DELAY = 1000; // 1 second

// /v2/me sits on the interactive sign-in path (the client gives signIn 20 s).
// Production logs showed the failure mode: the first attempt stalls with no
// answer until the timeout, and an immediate retry succeeds in ~200 ms (a
// normal /v2/me is ~250 ms). So fail FAST and retry more: 3 s per attempt,
// up to 2 retries with a short backoff (worst case ~3 + 0.25 + 3 + 0.5 + 3
// = 9.75 s, typical stall costs ~3.5 s instead of 9 s).
const VERIFY_TIMEOUT_MS = 3_000;
const VERIFY_MAX_RETRIES = 2;
const VERIFY_RETRY_DELAY_MS = 250;

// The payment calls below run inside /api/payments/pi/* (and the reconcile
// cron), whose budget is 30 s (maxDuration). They keep the default retries,
// so each attempt has to fail fast enough that the retries still fit:
// 4 attempts x 5 s + (1 + 2 + 4) s of backoff = 27 s worst case, instead of a
// hung socket holding the route open until the platform kills it.
const PAYMENT_TIMEOUT_MS = 5_000;

/**
 * Error carrying the HTTP status of the failed Pi API call (undefined when
 * Pi never answered: network error / timeout), so callers can classify it.
 */
export class PiApiRequestError extends Error {
  constructor(message: string, public readonly status?: number) {
    super(message);
    this.name = 'PiApiRequestError';
  }
}

// ============================================
// TYPES
// ============================================

interface PiUser {
  uid: string;
  username: string;
}

interface PiPayment {
  identifier: string;
  user_uid: string;
  amount: number;
  memo: string;
  metadata: Record<string, unknown>;
  from_address: string;
  to_address: string;
  direction: 'user_to_app' | 'app_to_user';
  network: 'Pi Network' | 'Pi Testnet';
  status: {
    developer_approved: boolean;
    transaction_verified: boolean;
    developer_completed: boolean;
    cancelled: boolean;
    user_cancelled: boolean;
  };
  transaction?: {
    txid: string;
    verified: boolean;
    _link: string;
  };
  created_at: string;
}

interface PiApiError {
  error: {
    message: string;
    type: string;
  };
}

// ============================================
// SIGNATURE VERIFICATION
// ============================================

/**
 * Verify Pi Network webhook signature
 * Uses HMAC SHA-256 for secure verification
 */
export function verifyPiSignature(
  body: string,
  signature: string,
  timestamp: string
): boolean {
  try {
    // Fail closed on anything malformed: every input must be a non-empty string.
    if (typeof body !== 'string' || body.length === 0) {return false;}
    if (typeof signature !== 'string' || signature.length === 0) {return false;}
    if (typeof timestamp !== 'string' || timestamp.length === 0) {return false;}

    const secret = process.env.PI_SECRET_KEY;
    if (!secret) {
      logger.error('❌ PI_SECRET_KEY not configured');
      return false;
    }

    // An HMAC-SHA256 hex digest is exactly 64 hex characters. Reject anything
    // else before comparing (also guarantees equal buffer lengths).
    if (!/^[0-9a-fA-F]{64}$/.test(signature)) {return false;}

    // Create payload: timestamp.body
    const payload = `${timestamp}.${body}`;

    const expected = crypto.createHmac('sha256', secret).update(payload).digest();
    const provided = Buffer.from(signature, 'hex');
    if (provided.length !== expected.length) {return false;}

    // Timing-safe comparison to prevent timing attacks
    return crypto.timingSafeEqual(provided, expected);
  } catch (error) {
    logger.error('❌ Signature verification error:', safeError(error));
    return false;
  }
}

// ============================================
// HTTP CLIENT WITH RETRY LOGIC
// ============================================

/**
 * Make HTTP request with automatic retry on failure
 */
async function makeRequest<T>(
  config: AxiosRequestConfig,
  retries: number = MAX_RETRIES,
  maxRetries: number = retries,
  retryDelay: number = RETRY_DELAY
): Promise<T> {
  try {
    const response = await axios(config);
    return response.data;
  } catch (error) {
    if (retries > 0 && shouldRetry(error)) {
      logger.log(`⚠️ Request failed, retrying... (${maxRetries - retries + 1}/${maxRetries})`);
      
      // Exponential backoff
      const delay = retryDelay * Math.pow(2, maxRetries - retries);
      await sleep(delay);
      
      return makeRequest<T>(config, retries - 1, maxRetries, retryDelay);
    }
    
    throw handleApiError(error);
  }
}

/**
 * Check if error is retryable
 */
function shouldRetry(error: unknown): boolean {
  if (!axios.isAxiosError(error)) {
    return false;
  }
  
  // Retry on network errors
  if (!error.response) {
    return true;
  }
  
  // Retry on 5xx errors and 429 (rate limit)
  const status = error.response.status;
  return status === 429 || (status >= 500 && status < 600);
}

/**
 * Handle API errors
 */
function handleApiError(error: unknown): Error {
  if (axios.isAxiosError(error)) {
    const axiosError = error as AxiosError<PiApiError>;
    
    if (axiosError.response?.data?.error) {
      const piError = axiosError.response.data.error;
      return new PiApiRequestError(
        `Pi API Error: ${piError.message} (${piError.type})`,
        axiosError.response.status
      );
    }
    
    if (axiosError.response) {
      return new PiApiRequestError(
        `Pi API Error: ${axiosError.response.status} ${axiosError.response.statusText}`,
        axiosError.response.status
      );
    }
    
    // No response at all: network failure or timeout.
    return new PiApiRequestError('Pi API Error: No response received');
  }
  
  return error instanceof Error ? error : new Error('Unknown error');
}

/**
 * Sleep utility
 */
function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// ============================================
// USER VERIFICATION
// ============================================

/**
 * Verify Pi user authentication token
 * Returns user data if token is valid
 */
export async function verifyPiUser(accessToken: string): Promise<PiUser> {
  if (typeof accessToken !== 'string' || accessToken.trim().length === 0) {
    throw new Error('Failed to verify Pi user token');
  }

  try {
    const user = await makeRequest<PiUser>({
      method: 'GET',
      url: `${PI_API_URL}/v2/me`,
      headers: {
        'Authorization': `Bearer ${accessToken}`,
      },
      timeout: VERIFY_TIMEOUT_MS,
    }, VERIFY_MAX_RETRIES, VERIFY_MAX_RETRIES, VERIFY_RETRY_DELAY_MS);

    // Never trust a malformed response: a uid is mandatory.
    if (!user || typeof user.uid !== 'string' || user.uid.length === 0) {
      throw new Error('Invalid response from Pi /v2/me');
    }
    return user;
  } catch (error) {
    logger.error('❌ User verification failed:', error instanceof Error ? error.message : error);
    if (error instanceof PiApiRequestError) {
      // Pi explicitly rejected the token -> the caller should answer 401.
      if (error.status === 401 || error.status === 403) {
        throw new Error('Invalid Pi access token');
      }
      // Pi unreachable / rate limited / failing -> transient, answer 503.
      if (error.status === undefined || error.status === 429 || error.status >= 500) {
        throw new Error('Pi service unavailable');
      }
    }
    throw new Error('Failed to verify Pi user token');
  }
}

// ============================================
// PAYMENT MANAGEMENT
// ============================================

/**
 * Get payment details from Pi Platform
 */
export async function getPayment(paymentId: string): Promise<PiPayment> {
  logger.log(`📋 Fetching payment: ${paymentId}`);
  
  if (!PI_API_KEY) {
    throw new Error('PI_API_KEY not configured');
  }
  
  try {
    const payment = await makeRequest<PiPayment>({
      method: 'GET',
      url: `${PI_API_URL}/v2/payments/${paymentId}`,
      headers: {
        'Authorization': `Key ${PI_API_KEY}`,
      },
      timeout: PAYMENT_TIMEOUT_MS,
    });
    
    logger.log(`✅ Payment fetched: ${payment.identifier}`);
    return payment;
  } catch (error) {
    logger.error('❌ Failed to fetch payment:', safeError(error));
    throw new Error(`Failed to get payment: ${paymentId}`);
  }
}

/**
 * Approve payment on Pi Platform
 * Must be called before payment can be completed
 */
export async function approvePayment(paymentId: string): Promise<void> {
  logger.log(`✅ Approving payment: ${paymentId}`);
  
  if (!PI_API_KEY) {
    throw new Error('PI_API_KEY not configured');
  }
  
  try {
    await makeRequest({
      method: 'POST',
      url: `${PI_API_URL}/v2/payments/${paymentId}/approve`,
      headers: {
        'Authorization': `Key ${PI_API_KEY}`,
      },
      timeout: PAYMENT_TIMEOUT_MS,
    });
    
    logger.log('✅ Payment approved successfully');
  } catch (error) {
    logger.error('❌ Failed to approve payment:', safeError(error));
    throw new Error(`Failed to approve payment: ${paymentId}`);
  }
}

/**
 * Complete payment on Pi Platform
 * Called after transaction is verified on blockchain
 */
export async function completePayment(
  paymentId: string,
  txid: string
): Promise<void> {
  logger.log(`🎉 Completing payment: ${paymentId}`);
  logger.log(`⛓️ Transaction ID: ${txid}`);
  
  if (!PI_API_KEY) {
    throw new Error('PI_API_KEY not configured');
  }
  
  try {
    await makeRequest({
      method: 'POST',
      url: `${PI_API_URL}/v2/payments/${paymentId}/complete`,
      headers: {
        'Authorization': `Key ${PI_API_KEY}`,
        'Content-Type': 'application/json',
      },
      data: { txid },
      timeout: PAYMENT_TIMEOUT_MS,
    });
    
    logger.log('✅ Payment completed successfully');
  } catch (error) {
    logger.error('❌ Failed to complete payment:', safeError(error));
    throw new Error(`Failed to complete payment: ${paymentId}`);
  }
}

/**
 * Cancel payment on Pi Platform
 */
export async function cancelPayment(paymentId: string): Promise<void> {
  logger.log(`❌ Cancelling payment: ${paymentId}`);
  
  if (!PI_API_KEY) {
    throw new Error('PI_API_KEY not configured');
  }
  
  try {
    await makeRequest({
      method: 'POST',
      url: `${PI_API_URL}/v2/payments/${paymentId}/cancel`,
      headers: {
        'Authorization': `Key ${PI_API_KEY}`,
      },
      timeout: PAYMENT_TIMEOUT_MS,
    });
    
    logger.log('✅ Payment cancelled successfully');
  } catch (error) {
    logger.error('❌ Failed to cancel payment:', safeError(error));
    throw new Error(`Failed to cancel payment: ${paymentId}`);
  }
}

/**
 * Get incomplete payment for user
 * Used to find and complete interrupted payments
 */
export async function getIncompletePayment(
  paymentId: string
): Promise<PiPayment | null> {
  try {
    const payment = await getPayment(paymentId);
    
    // Check if payment is incomplete
    if (
      !payment.status.developer_completed &&
      !payment.status.cancelled &&
      !payment.status.user_cancelled
    ) {
      return payment;
    }
    
    return null;
  } catch (error) {
    logger.error('Failed to get incomplete payment:', safeError(error));
    return null;
  }
}

// ============================================
// A2U PAYMENTS (APP TO USER)
// ============================================

/**
 * Create App-to-User payment
 * Used for refunds or rewards
 */
export async function createA2UPayment(
  userId: string,
  amount: number,
  memo: string,
  metadata: Record<string, unknown> = {}
): Promise<string> {
  logger.log('💸 Creating A2U payment');
  logger.log(`💰 Amount: ${amount} Pi`);
  
  if (!PI_API_KEY) {
    throw new Error('PI_API_KEY not configured');
  }
  
  try {
    const response = await makeRequest<{ identifier: string }>({
      method: 'POST',
      url: `${PI_API_URL}/v2/payments`,
      headers: {
        'Authorization': `Key ${PI_API_KEY}`,
        'Content-Type': 'application/json',
      },
      data: {
        payment: {
          amount,
          memo,
          metadata,
          uid: userId,
        },
      },
    });
    
    logger.log(`✅ A2U payment created: ${response.identifier}`);
    return response.identifier;
  } catch (error) {
    logger.error('❌ Failed to create A2U payment:', safeError(error));
    throw new Error('Failed to create App-to-User payment');
  }
}

// ============================================
// VALIDATION HELPERS
// ============================================

/**
 * Validate payment amount
 */
export function validatePaymentAmount(amount: number): boolean {
  return amount > 0 && amount <= 1000000 && Number.isFinite(amount);
}

/**
 * Validate memo
 */
export function validateMemo(memo: string): boolean {
  return memo.length > 0 && memo.length <= 200;
}

/**
 * Check if Pi API is configured
 */
export function isPiConfigured(): boolean {
  return !!(PI_API_KEY && PI_SECRET);
}

/**
 * Get Pi environment
 */
export function getPiEnvironment(): 'production' | 'sandbox' {
  return process.env.PI_SANDBOX === 'true' ? 'sandbox' : 'production';
}

// ============================================
// EXPORTS
// ============================================

export type { PiUser, PiPayment, PiApiError };
