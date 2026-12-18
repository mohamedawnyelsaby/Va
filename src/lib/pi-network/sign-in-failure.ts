// These app-owned codes, not raw errors or response text, are safe to display
// through the sign-in translations. Codes from any wire response are untrusted.
const reasons = [
  'PiBrowserNotDetected',
  'PiSdkInitFailed',
  'PiCancelled',
  'PiSdkRejected',
  'PiVerifyFailed',
  'PiServiceUnavailable',
  'PiServerError',
  'AccountInactive',
  'PiSessionMissing',
  'PiTimedOut',
] as const;

export type PiSignInFailure = (typeof reasons)[number];

export class PiSignInError extends Error {
  constructor(public readonly code: PiSignInFailure) {
    super(code);
    this.name = 'PiSignInError';
  }
}

export function readPiSignInFailure(value: unknown): PiSignInFailure {
  if (value === 'CredentialsSignin' || value === 'PiUidMismatch') {return 'PiVerifyFailed';}
  return reasons.find((reason) => reason === value) ?? 'PiServerError';
}

// The web SDK can load in a regular browser too. Use positive Pi Browser
// signals or framing to avoid calling an SDK load failure "no Pi Browser".
// Presentation only: none of these signals authorize sign-in or a payment.
export function sdkNotLoadedReason(): PiSignInFailure {
  if (typeof window === 'undefined') {return 'PiBrowserNotDetected';}
  const inPiContext = window.parent !== window
    || /PiBrowser/i.test(navigator.userAgent);
  return inPiContext ? 'PiSdkInitFailed' : 'PiBrowserNotDetected';
}

export function sdkAuthFailure(error: unknown): PiSignInFailure {
  // The current Pi.authenticate SDK throws these exact messages. It wraps
  // failures of its own /v2/me call as "Authentication failed.", so an opaque
  // failure cannot tell us the account's eligibility or why the token failed.
  const message = typeof error === 'string' ? error
    : typeof error === 'object' && error !== null && 'message' in error ? error.message : undefined;
  if (message === 'User consent cancelled') {return 'PiCancelled';}
  if (message === 'Method unsupported in PiNet') {return 'PiBrowserNotDetected';}
  if (message === 'Network error: Failed to check previous consent scopes'
    || message === 'Network error: Failed to record user consent') {return 'PiServiceUnavailable';}
  if (typeof message === 'string' && /^Messaging promise with id \d+ timed out after \d+ms\.$/.test(message)) {
    return sdkNotLoadedReason() === 'PiBrowserNotDetected' ? 'PiBrowserNotDetected' : 'PiTimedOut';
  }
  return 'PiSdkRejected';
}

// The server-side Pi /v2/me adapter already reduces upstream errors to these
// fixed messages. Do not match substrings or interpret a 401/403 as KYC.
export function piVerificationFailure(error: unknown): PiSignInFailure {
  if (error instanceof Error) {
    if (error.message === 'Invalid Pi access token' || error.message === 'Failed to verify Pi user token') {
      return 'PiVerifyFailed';
    }
    if (error.message === 'Pi service unavailable') {return 'PiServiceUnavailable';}
  }
  return 'PiServerError';
}
