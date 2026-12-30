// src/components/providers/pi-provider.tsx
'use client';
import { isPiSandbox } from '@/lib/pi-network/sandbox';
import { PiSignInError, readPiSignInFailure, sdkAuthFailure, sdkNotLoadedReason } from '@/lib/pi-network/sign-in-failure';

import { 
  createContext, 
  useContext, 
  useEffect, 
  useState, 
  useCallback,
  useRef,
  ReactNode, 
} from 'react';
import { logger } from '@/lib/logger';
import { clearSessionToken, forgetSessionToken, setSessionToken } from '@/lib/auth/session-token-client';

// ============================================
// Types & Interfaces
// ============================================

interface PiUser {
  uid: string;
  username: string;
  accessToken?: string;
}

interface PiPaymentData {
  amount: number;
  memo: string;
  metadata?: Record<string, unknown>;
}

interface PiPaymentCallbacks {
  onReadyForServerApproval: (paymentId: string) => Promise<void>;
  onReadyForServerCompletion: (paymentId: string, txid: string) => Promise<void>;
  onCancel: (paymentId: string) => void;
  onError: (error: Error, payment?: PiSdkPayment) => void;
}

interface PiPayment {
  identifier: string;
  amount: number;
  memo: string;
  status: 'pending' | 'approved' | 'completed' | 'cancelled' | 'failed';
  createdAt: Date;
  txid?: string;
}

// Raw shape of a payment object as the Pi SDK itself hands it to us
// (snake_case, matching Pi Network's wire format) — distinct from our
// own camelCase PiPayment above, which is what we normalize it into.
interface PiSdkPayment {
  identifier: string;
  amount: number;
  memo?: string;
  created_at?: string;
  [key: string]: unknown;
}

interface PiSdkAuthResult {
  accessToken?: string;
  user: {
    uid: string;
    username: string;
  };
}

interface PiSDK {
  init: (config: { version: string; sandbox?: boolean }) => void | Promise<void>;
  authenticate: (
    scopes: string[],
    onIncompletePaymentFound: (payment: PiSdkPayment) => void
  ) => Promise<PiSdkAuthResult>;
  createPayment: (
    data: PiPaymentData,
    callbacks: {
      onReadyForServerApproval: (paymentId: string) => Promise<void>;
      onReadyForServerCompletion: (paymentId: string, txid: string) => Promise<void>;
      onCancel: (paymentId: string) => void;
      onError: (error: Error, payment?: PiSdkPayment) => void;
    }
  ) => Promise<void>;
  openShareDialog: (title: string, message: string) => void;
}

declare global {
  interface Window {
    Pi?: PiSDK;
  }
}

type PiSDKStatus = 
  | 'initializing'
  | 'available'
  | 'unavailable'
  | 'error';

interface PiContextType {
  // Status
  sdkStatus: PiSDKStatus;
  isAvailable: boolean;
  isInitialized: boolean;
  isSandbox: boolean;
  
  // User
  isAuthenticated: boolean;
  user: PiUser | null;
  
  // Payments
  activePayment: PiPayment | null;
  paymentHistory: PiPayment[];
  
  // Methods
  authenticate: (scopes?: string[]) => Promise<PiUser>;
  logout: () => void;
  createPayment: (data: PiPaymentData, callbacks: PiPaymentCallbacks) => Promise<void>;
  getPaymentStatus: (paymentId: string) => Promise<unknown>;
  
  // Utils
  share: (title: string, message: string) => void;
  openShareDialog: (title: string, message: string) => void;
}

// ============================================
// Security Constants
// ============================================

const SECURITY_CONFIG = {
  MAX_PAYMENT_AMOUNT: 1000000, // Maximum Pi amount allowed
  MIN_PAYMENT_AMOUNT: 0.01, // Minimum Pi amount
  MAX_MEMO_LENGTH: 200,
  SESSION_TIMEOUT: 24 * 60 * 60 * 1000, // 24 hours
  PAYMENT_TIMEOUT: 5 * 60 * 1000, // 5 minutes
  MAX_RETRY_ATTEMPTS: 3,
  RATE_LIMIT_WINDOW: 60 * 1000, // 1 minute
  MAX_REQUESTS_PER_WINDOW: 10,
};

// ============================================
// Security Utilities
// ============================================

class SecurityManager {
  private requestTimestamps: number[] = [];
  private paymentAttempts: Map<string, number> = new Map();

  // Rate limiting
  checkRateLimit(): boolean {
    const now = Date.now();
    this.requestTimestamps = this.requestTimestamps.filter(
      timestamp => now - timestamp < SECURITY_CONFIG.RATE_LIMIT_WINDOW
    );

    if (this.requestTimestamps.length >= SECURITY_CONFIG.MAX_REQUESTS_PER_WINDOW) {
      logger.warn('🚫 Rate limit exceeded');
      return false;
    }

    this.requestTimestamps.push(now);
    return true;
  }

  // Validate payment data
  validatePaymentData(data: PiPaymentData): { valid: boolean; error?: string } {
    // Amount validation
    if (typeof data.amount !== 'number' || isNaN(data.amount)) {
      return { valid: false, error: 'Amount must be a valid number' };
    }

    if (data.amount < SECURITY_CONFIG.MIN_PAYMENT_AMOUNT) {
      return { valid: false, error: `Minimum payment is ${SECURITY_CONFIG.MIN_PAYMENT_AMOUNT} Pi` };
    }

    if (data.amount > SECURITY_CONFIG.MAX_PAYMENT_AMOUNT) {
      return { valid: false, error: `Maximum payment is ${SECURITY_CONFIG.MAX_PAYMENT_AMOUNT} Pi` };
    }

    // Memo validation
    if (!data.memo || typeof data.memo !== 'string') {
      return { valid: false, error: 'Memo is required' };
    }

    const cleanMemo = data.memo.trim();
    if (cleanMemo.length === 0) {
      return { valid: false, error: 'Memo cannot be empty' };
    }

    if (cleanMemo.length > SECURITY_CONFIG.MAX_MEMO_LENGTH) {
      return { valid: false, error: `Memo too long (max ${SECURITY_CONFIG.MAX_MEMO_LENGTH} characters)` };
    }

    // Check for malicious content
    if (this.containsMaliciousContent(cleanMemo)) {
      return { valid: false, error: 'Invalid memo content' };
    }

    // Metadata validation
    if (data.metadata) {
      try {
        const metadataStr = JSON.stringify(data.metadata);
        if (metadataStr.length > 1000) {
          return { valid: false, error: 'Metadata too large' };
        }
      } catch {
        return { valid: false, error: 'Invalid metadata format' };
      }
    }

    return { valid: true };
  }

  // Check for malicious content
  private containsMaliciousContent(text: string): boolean {
    const maliciousPatterns = [
      /<script[^>]*>.*?<\/script>/gi,
      /javascript:/gi,
      /on\w+\s*=/gi,
      /<iframe/gi,
      /eval\(/gi,
    ];

    return maliciousPatterns.some(pattern => pattern.test(text));
  }

  // Track payment attempts to prevent abuse
  canAttemptPayment(userId: string): boolean {
    const attempts = this.paymentAttempts.get(userId) || 0;
    if (attempts >= SECURITY_CONFIG.MAX_RETRY_ATTEMPTS) {
      logger.warn('🚫 Maximum payment attempts reached');
      return false;
    }
    return true;
  }

  incrementPaymentAttempts(userId: string): void {
    const current = this.paymentAttempts.get(userId) || 0;
    this.paymentAttempts.set(userId, current + 1);
    
    // Reset after timeout
    setTimeout(() => {
      this.paymentAttempts.delete(userId);
    }, SECURITY_CONFIG.RATE_LIMIT_WINDOW);
  }

  // Sanitize user input
  sanitizeString(input: string): string {
    return input
      .trim()
      .replace(/[<>"']/g, '') // Remove potentially dangerous characters
      .substring(0, 500); // Limit length
  }
}

// ============================================
// Context
// ============================================

const PiContext = createContext<PiContextType | null>(null);

// ============================================
// Provider Component
// ============================================

// Sign-in diagnostics: the sign-in page listens for these and prints them on
// screen, because Pi Browser has no DevTools. No data is sent anywhere.
function emitPiStage(stage: string) {
  try {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('pi-stage', { detail: stage }));
    }
  } catch {
    /* diagnostics must never affect sign-in */
  }
}

/**
 * PI-2: is the hotel catalogue open?
 *
 * The middleware gate and the provenance filter decide it, and the home page
 * reads the same answer off GET /api/hotels (`pagination.limit === 0` while the
 * gate is closed). Cached for the page life: it changes with a deploy, not
 * within a visit. A failed check answers false, which asks for the smaller
 * consent - the safe direction if the flag is unknown.
 */
// null until the answer is known; the sign-in path reads it synchronously, so
// an unknown flag asks for the smaller consent rather than delaying sign-in.
let catalogueOpen: boolean | null = null;
let catalogueProbe: Promise<boolean> | null = null;

export function isCatalogueOpen(): Promise<boolean> {
  if (!catalogueProbe) {
    catalogueProbe = fetch('/api/hotels?limit=1', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((body: { pagination?: { limit?: number } } | null) => (body?.pagination?.limit ?? 0) !== 0)
      .catch(() => false)
      .then((open) => {
        catalogueOpen = open;
        return open;
      });
  }
  return catalogueProbe;
}

/** Test seam: forget the cached answer. */
export function resetCatalogueOpenCache(): void {
  catalogueProbe = null;
  catalogueOpen = null;
}

export function PiProvider({ children }: { children: ReactNode }) {
  // State
  const [sdkStatus, setSdkStatus] = useState<PiSDKStatus>('initializing');
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [user, setUser] = useState<PiUser | null>(null);
  const [activePayment, setActivePayment] = useState<PiPayment | null>(null);
  const [paymentHistory, setPaymentHistory] = useState<PiPayment[]>([]);
  
  // Refs
  const initializationAttempts = useRef(0);
  const sdkCheckInterval = useRef<NodeJS.Timeout | null>(null);
  const securityManager = useRef(new SecurityManager());
  const paymentTimeouts = useRef<Map<string, NodeJS.Timeout>>(new Map());

  // ============================================
  // Session Management (Secure)
  // ============================================

  /**
   * Clear the signed-in state this tab holds.
   *
   * `forgetStoredToken` also deletes the token in localStorage, which every tab
   * of this origin shares. Only an explicit sign-out or a server that says the
   * session is invalid may do that: a failed attempt here says nothing about
   * the session another tab is holding, and deleting the shared key would sign
   * that tab out with no credential to fall back on.
   */
  const clearSession = useCallback(
    (options: { forgetStoredToken?: boolean; keepToken?: boolean } = {}) => {
    if (options.keepToken) {
      // Nothing happens to the session token. A failed sign-in attempt says
      // nothing about the session this tab already holds, and since AUTH-2 the
      // in-memory token is the whole credential - dropping it here would end a
      // live session because someone cancelled a Pi prompt.
    } else if (options.forgetStoredToken) {
      clearSessionToken();
    } else {
      forgetSessionToken();
    }
    try {
      localStorage.removeItem('pi_user');
      localStorage.removeItem('pi_user_timestamp');
      setUser(null);
      setIsAuthenticated(false);
    } catch (error) {
      logger.error('❌ Session clear failed:', error);
    }
    },
    []
  );

  const saveSession = useCallback((userData: PiUser) => {
    try {
      // Never store access token in localStorage for security
      const safeUserData = {
        uid: userData.uid,
        username: userData.username,
      };
      
      localStorage.setItem('pi_user', JSON.stringify(safeUserData));
      localStorage.setItem('pi_user_timestamp', Date.now().toString());
      
    } catch (error) {
      logger.error('❌ Session save failed:', error);
    }
  }, []);

  const restoreSession = useCallback(() => {
    try {
      const savedUser = localStorage.getItem('pi_user');
      const savedTimestamp = localStorage.getItem('pi_user_timestamp');
      
      if (!savedUser || !savedTimestamp) {
        return;
      }

      // Check session timeout
      const timestamp = parseInt(savedTimestamp, 10);
      if (Date.now() - timestamp > SECURITY_CONFIG.SESSION_TIMEOUT) {
        logger.log('⏰ Session expired');
        clearSession();
        return;
      }

      const userData = JSON.parse(savedUser);
      
      // Validate user data structure
      if (!userData.uid || !userData.username) {
        logger.warn('⚠️ Invalid session data');
        clearSession();
        return;
      }

      setUser(userData);
      setIsAuthenticated(true);
      logger.log('✅ Session restored:', userData.username);

      // The saved name only proves the user signed in on this device once.
      // Confirm there is still a real server session; otherwise the header
      // shows a signed-in user while protected pages redirect to sign-in.
      // A network failure leaves things as they are (no false sign-out).
      fetch('/api/auth/session', { cache: 'no-store' })
        .then((res) => (res.ok ? res.json() : null))
        .then((session) => {
          if (session && !session.user) {
            // The server has no session for this request: the token is spent.
            clearSession({ forgetStoredToken: true });
          }
        })
        .catch(() => undefined);
      
    } catch (error) {
      logger.error('❌ Session restore failed:', error);
      clearSession();
    }
  }, [clearSession]);

  // ============================================
  // SDK Initialization - FIXED VERSION
  // ============================================

  useEffect(() => {
    let mounted = true;
    let piHandled = false;
    let sdkScript: HTMLScriptElement | null = null;
    let scriptWatcher: MutationObserver | null = null;
    let giveUpTimer: ReturnType<typeof setTimeout> | null = null;

    // The SDK <script> is injected by next/script after hydration
    // (layout.tsx:158, strategy="afterInteractive"), so on a slow connection it
    // can arrive long after this effect runs. Bind the initialisation to its
    // load event instead of trusting a fixed number of polls.
    const SDK_SCRIPT_SELECTOR = 'script[src*="pi-sdk"]';
    // Fallback only, for a load event that never arrives (script blocked before
    // it fired one). Long enough for a slow mobile load, and bounded so a
    // device that will never have the SDK stops checking instead of looping.
    const FALLBACK_CHECK_INTERVAL_MS = 300;
    const FALLBACK_WINDOW_MS = 25_000;

    function stopPolling() {
      if (sdkCheckInterval.current) {
        clearInterval(sdkCheckInterval.current);
        sdkCheckInterval.current = null;
      }
      if (giveUpTimer) {
        clearTimeout(giveUpTimer);
        giveUpTimer = null;
      }
    }

    function stopWatchingScript() {
      if (scriptWatcher) {
        scriptWatcher.disconnect();
        scriptWatcher = null;
      }
      if (sdkScript) {
        sdkScript.removeEventListener('load', initializePiSDK);
        sdkScript = null;
      }
    }

    // Attach to the SDK script the moment it exists in the page.
    function watchForSdkScript() {
      if (sdkScript || typeof document === 'undefined') {return;}
      const script = document.querySelector<HTMLScriptElement>(SDK_SCRIPT_SELECTOR);
      if (script) {
        sdkScript = script;
        script.addEventListener('load', initializePiSDK);
      }
    }

    // Returns true once the SDK has been dealt with (initialised, or the init
    // itself failed), false while the script is still on its way.
    function initializePiSDK() {
      if (!mounted || piHandled) {return true;}

      // Check if we're in browser
      if (typeof window === 'undefined') {
        setSdkStatus('unavailable');
        return true;
      }

      // Check if Pi SDK exists
      const Pi = window.Pi;

      if (!Pi) {
        initializationAttempts.current++;
        // Keep the log to the old five lines; the fallback below now runs for
        // seconds rather than attempts, and must not flood the console.
        if (initializationAttempts.current <= 5) {
          logger.log(`⏳ Waiting for Pi SDK... (check ${initializationAttempts.current})`);
        }
        // The script may not even be in the page yet: watch for it so its load
        // event initialises us, with the bounded timer as the safety net.
        watchForSdkScript();
        return false;
      }

      piHandled = true;
      stopPolling();
      stopWatchingScript();

      // Pi SDK is available!
      try {
        // Build flag OR detected at runtime (Pi Browser opens Testnet apps
        // inside sandbox.minepi.com). A wrong mode makes Pi.authenticate hang.
        const isSandbox = isPiSandbox();
        
        logger.log('🔧 Initializing Pi SDK...');
        
        // Newer SDK versions initialize asynchronously. Keep the loader
        // bounded, but still recover if the same init eventually succeeds.
        giveUpTimer = setTimeout(() => {
          handleInitFailure(new Error('Pi SDK initialization timed out'));
        }, FALLBACK_WINDOW_MS);
        Promise.resolve(Pi.init({
          version: '2.0',
          sandbox: isSandbox,
        })).then(() => {
          stopPolling();
          if (!mounted) {return;}
          setSdkStatus('available');
          logger.log('✅ Pi Network SDK initialized successfully');
          logger.log(`🌍 Environment: ${isSandbox ? 'SANDBOX (TEST MODE)' : 'PRODUCTION'}`);
          restoreSession();
        }).catch(handleInitFailure);
      } catch (error) {
        handleInitFailure(error);
      }

      return true;
    }

    function handleInitFailure(error: unknown) {
      stopPolling();
      logger.error('❌ Pi SDK initialization failed:', error);
      if (mounted) {setSdkStatus('error');}
    }

    // Covers the fast path: the script finished loading before this effect ran.
    const sdkHandled = initializePiSDK();

    if (!sdkHandled) {
      // The script element may not exist yet, so watch <head> for it and bind to
      // its load event as soon as it appears.
      if (typeof MutationObserver !== 'undefined' && typeof document !== 'undefined') {
        scriptWatcher = new MutationObserver(() => { watchForSdkScript(); });
        scriptWatcher.observe(document.head, { childList: true, subtree: true });
      }
      watchForSdkScript();

      // Bounded fallback check, for a script whose load event never fires.
      sdkCheckInterval.current = setInterval(initializePiSDK, FALLBACK_CHECK_INTERVAL_MS);

      giveUpTimer = setTimeout(() => {
        if (!mounted) {return;}
        stopPolling();
        // The load listener stays: a script that turns up later is still a
        // working SDK, and initialising then is the right answer. What stops
        // here is the retrying, not the ability to recover.
        logger.error('❌ CRITICAL: Pi SDK Failed to load!');
        logger.warn('💡 Fix: Make sure:');
        logger.warn('  1. Pi SDK script is in layout.tsx <head>: <Script src="https://sdk.minepi.com/pi-sdk.js" />');
        logger.warn('  2. NEXT_PUBLIC_PI_SANDBOX=true in .env.local');
        logger.warn('  3. You are using Pi Browser or Pi Network testnet');
        setSdkStatus('unavailable');
      }, FALLBACK_WINDOW_MS);
    }

    // Snapshot the timeouts map for cleanup — paymentTimeouts.current is a
    // stable Map (only ever mutated in place, never reassigned), but ESLint
    // can't know that statically, so we capture the reference explicitly.
    const timeoutsAtMount = paymentTimeouts.current;

    // Cleanup
    return () => {
      mounted = false;
      stopPolling();
      stopWatchingScript();
      // Clear all payment timeouts
      timeoutsAtMount.forEach(timeout => clearTimeout(timeout));
      timeoutsAtMount.clear();
    };
  }, [restoreSession]);

  // ============================================
  // Authentication (Secure)
  // ============================================

  // Handle incomplete payments.
  //
  // The Pi SDK calls this when the user has a payment left open from a
  // previous session (app closed mid-flow, network drop, etc). Pi will not
  // let the user start a new payment until this one is resolved. This used
  // to only be stored in local React state — the server never found out,
  // so the payment could stay stuck forever, or (worse) could have actually
  // gone through on the blockchain with the booking never confirmed and the
  // cashback never credited. Now it's handed straight to the server, which
  // asks Pi for the real status and finalizes/cancels it accordingly.
  const handleIncompletePayment = useCallback((payment: PiSdkPayment) => {
    logger.log('🔄 Handling incomplete payment:', payment);

    try {
      // Validate incomplete payment data
      if (!payment?.identifier || !payment?.amount) {
        logger.warn('⚠️ Invalid incomplete payment data');
        return;
      }

      const incompletePayment: PiPayment = {
        identifier: payment.identifier,
        amount: Number(payment.amount),
        memo: payment.memo || 'Incomplete payment',
        status: 'pending',
        createdAt: payment.created_at ? new Date(payment.created_at) : new Date(),
      };

      setActivePayment(incompletePayment);
      setPaymentHistory(prev => {
        // Prevent duplicates
        if (prev.some(p => p.identifier === incompletePayment.identifier)) {
          return prev;
        }
        return [incompletePayment, ...prev];
      });

      fetch('/api/payments/pi/recover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ piPaymentId: payment.identifier }),
      })
        .then(async (res) => {
          const result = await res.json().catch(() => ({}));
          if (!res.ok) {
            logger.error('❌ Incomplete payment recovery failed:', result);
            return;
          }
          logger.log('✅ Incomplete payment recovered:', result);
          setActivePayment(prev =>
            prev && prev.identifier === incompletePayment.identifier
              ? { ...prev, status: result.resolved === 'finalized' || result.resolved === 'already_completed' ? 'completed' : 'cancelled' }
              : prev
          );
        })
        .catch((err) => {
          // The user can still use the app; the SDK will report this same
          // incomplete payment again next time it authenticates, so this
          // isn't a lost cause — just log it.
          logger.error('❌ Incomplete payment recovery request failed:', err);
        });
    } catch (error) {
      logger.error('❌ Failed to handle incomplete payment:', error);
    }
  }, []);

  useEffect(() => {
    // PI-2: learn the catalogue flag once per page, so authenticate() can read
    // it without a network wait in the sign-in path.
    void isCatalogueOpen();
  }, []);

  const authenticate = useCallback(async (scopes?: string[]): Promise<PiUser> => {
    // Check rate limit
    if (!securityManager.current.checkRateLimit()) {
      throw new PiSignInError('PiServerError');
    }

    if (sdkStatus !== 'available') {
      throw new PiSignInError(sdkStatus === 'unavailable' ? sdkNotLoadedReason() : 'PiSdkInitFailed');
    }

    const Pi = window.Pi;
    if (!Pi) {
      throw new PiSignInError('PiSdkInitFailed');
    }

    try {
      logger.log('🔐 Authenticating with Pi Network...');
      
      // PI-2: while the catalogue is closed the app cannot take a payment - the
      // middleware refuses a booking and lists no hotel - so it must not ask for
      // payment permission. The flag is the same one the home page reads, read
      // synchronously here: sign-in never waits on it, and an unknown flag asks
      // for the smaller consent.
      const requestedScopes = scopes ?? (catalogueOpen === true ? ['username', 'payments'] : ['username']);

      // Validate scopes
      const validScopes = ['username', 'payments'];
      const sanitizedScopes = requestedScopes.filter(scope => validScopes.includes(scope));
      
      if (sanitizedScopes.length === 0) {
        throw new Error('Invalid authentication scopes');
      }

      emitPiStage('Pi.authenticate called');
      const auth = await Pi.authenticate(sanitizedScopes, (payment: PiSdkPayment) => {
        emitPiStage('incomplete payment callback');
        logger.log('📦 Incomplete payment found during auth:', payment);
        handleIncompletePayment(payment);
      });

      emitPiStage('Pi.authenticate resolved');
      // Validate authentication response
      if (!auth?.user?.uid || !auth?.user?.username || typeof auth.accessToken !== 'string' || !auth.accessToken.trim()) {
        throw new PiSignInError('PiVerifyFailed');
      }

      const userData: PiUser = {
        uid: securityManager.current.sanitizeString(auth.user.uid),
        username: securityManager.current.sanitizeString(auth.user.username),
        accessToken: auth.accessToken, // Keep in memory only
      };

      // Do not mark the client signed in until Va verifies the Pi token.
      try {
        emitPiStage('backend verify sent');
        const verifyResponse = await fetch('/api/auth/pi/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ accessToken: auth.accessToken, uid: userData.uid }),
        });
        emitPiStage(`backend verify HTTP ${verifyResponse.status}`);
        const result = await verifyResponse.json();
        if (!verifyResponse.ok) {
          throw new PiSignInError(readPiSignInFailure(result?.code));
        }
        if (result?.verified !== true) {throw new PiSignInError('PiServerError');}

        // The verify response also carries a signed session token. It stays in
        // memory for now: a browser that keeps the NextAuth cookie needs no
        // JS-readable credential, and the sign-in page persists this one only
        // after the server reports the cookie was not kept.
        if (typeof result?.sessionToken === 'string' && result.sessionToken) {
          setSessionToken(result.sessionToken);
        }
        emitPiStage('backend verify body read');
      } catch (error) {
        logger.error('❌ Backend verification failed:', error);
        throw error instanceof PiSignInError ? error : new PiSignInError('PiServerError');
      }

      setUser(userData);
      setIsAuthenticated(true);
      saveSession(userData);
      logger.log('✅ Authentication successful:', userData.username);

      return userData;

    } catch (error) {
      logger.error('❌ Authentication failed:', error);
      // The session this tab holds is not what failed.
      clearSession({ keepToken: true });
      throw error instanceof PiSignInError ? error : new PiSignInError(sdkAuthFailure(error));
    }
  }, [sdkStatus, saveSession, clearSession, handleIncompletePayment]);

  const logout = useCallback(() => {
    // An explicit sign-out ends the session on every transport.
    clearSession({ forgetStoredToken: true });
    setActivePayment(null);
    setPaymentHistory([]);
    logger.log('👋 Logged out from Pi Network');
  }, [clearSession]);

  // ============================================
  // Payment Management (Secure)
  // ============================================

  const createPayment = useCallback(async (
    paymentData: PiPaymentData,
    callbacks: PiPaymentCallbacks
  ): Promise<void> => {
    // Security checks
    if (!securityManager.current.checkRateLimit()) {
      throw new Error('Too many payment requests. Please wait.');
    }

    if (sdkStatus !== 'available') {
      throw new Error('Pi SDK is not available');
    }

    if (!isAuthenticated || !user) {
      throw new Error('Please authenticate first');
    }

    if (!securityManager.current.canAttemptPayment(user.uid)) {
      throw new Error('Too many payment attempts. Please try again later.');
    }

    const Pi = window.Pi;
    if (!Pi) {
      throw new Error('Pi SDK not found');
    }

    // Validate payment data
    const validation = securityManager.current.validatePaymentData(paymentData);
    if (!validation.valid) {
      throw new Error(validation.error);
    }

    // Sanitize inputs
    const sanitizedData: PiPaymentData = {
      amount: Number(paymentData.amount.toFixed(7)), // Pi has 7 decimals
      memo: securityManager.current.sanitizeString(paymentData.memo),
      metadata: paymentData.metadata,
    };

    try {
      logger.log('💳 Creating payment...', sanitizedData);

      securityManager.current.incrementPaymentAttempts(user.uid);

      const payment: PiPayment = {
        identifier: '',
        amount: sanitizedData.amount,
        memo: sanitizedData.memo,
        status: 'pending',
        createdAt: new Date(),
      };

      setActivePayment(payment);

      // Set payment timeout
      const timeoutId = setTimeout(() => {
        logger.warn('⏰ Payment timeout');
        setActivePayment(prev => prev ? { ...prev, status: 'failed' } : null);
        callbacks.onError(new Error('Payment timeout'));
      }, SECURITY_CONFIG.PAYMENT_TIMEOUT);

      await Pi.createPayment(
        sanitizedData,
        {
          onReadyForServerApproval: async (paymentId: string) => {
            logger.log('📝 Payment ready for server approval:', paymentId);
            
            // Validate payment ID
            if (!paymentId || typeof paymentId !== 'string') {
              throw new Error('Invalid payment ID');
            }

            setActivePayment(prev => prev ? { 
              ...prev, 
              identifier: paymentId, 
              status: 'pending', 
            } : null);

            try {
              // Critical: Server must approve before blockchain submission
              await callbacks.onReadyForServerApproval(paymentId);
              
              setActivePayment(prev => prev ? { 
                ...prev, 
                status: 'approved', 
              } : null);
              
              logger.log('✅ Server approved payment');
              
            } catch (error) {
              logger.error('❌ Server approval failed:', error);
              clearTimeout(timeoutId);
              paymentTimeouts.current.delete(paymentId);
              
              setActivePayment(prev => prev ? { 
                ...prev, 
                status: 'failed', 
              } : null);
              
              throw error;
            }
          },

          onReadyForServerCompletion: async (paymentId: string, txid: string) => {
            logger.log('⛓️ Payment ready for completion:', paymentId, txid);
            
            // Clear timeout
            clearTimeout(timeoutId);
            paymentTimeouts.current.delete(paymentId);

            // Validate transaction ID
            if (!txid || typeof txid !== 'string') {
              throw new Error('Invalid transaction ID');
            }
            
            try {
              // Critical: Server must complete and verify on blockchain
              await callbacks.onReadyForServerCompletion(paymentId, txid);
              
              const completedPayment: PiPayment = {
                identifier: paymentId,
                amount: sanitizedData.amount,
                memo: sanitizedData.memo,
                status: 'completed',
                createdAt: new Date(),
                txid,
              };

              setActivePayment(completedPayment);
              setPaymentHistory(prev => [completedPayment, ...prev]);
              
              logger.log('✅ Payment completed successfully!');
              
              // Clear active payment after delay
              setTimeout(() => {
                setActivePayment(null);
              }, 5000);

            } catch (error) {
              logger.error('❌ Server completion failed:', error);
              setActivePayment(prev => prev ? { 
                ...prev, 
                status: 'failed', 
              } : null);
              throw error;
            }
          },

          onCancel: (paymentId: string) => {
            logger.log('❌ Payment cancelled by user:', paymentId);
            clearTimeout(timeoutId);
            paymentTimeouts.current.delete(paymentId);
            
            setActivePayment(prev => prev ? { 
              ...prev, 
              status: 'cancelled', 
            } : null);
            
            callbacks.onCancel(paymentId);
            
            setTimeout(() => {
              setActivePayment(null);
            }, 3000);
          },

          onError: (error: Error, payment?: PiSdkPayment) => {
            logger.error('💥 Payment error:', error, payment);
            clearTimeout(timeoutId);
            if (payment?.identifier) {
              paymentTimeouts.current.delete(payment.identifier);
            }
            
            setActivePayment(prev => prev ? { 
              ...prev, 
              status: 'failed', 
            } : null);
            
            callbacks.onError(error, payment);
            
            setTimeout(() => {
              setActivePayment(null);
            }, 5000);
          },
        }
      );

      paymentTimeouts.current.set(payment.identifier || 'temp', timeoutId);

    } catch (error) {
      logger.error('❌ Payment creation failed:', error);
      setActivePayment(null);
      throw error;
    }
  }, [sdkStatus, isAuthenticated, user]);

  // Get payment status from server
  const getPaymentStatus = useCallback(async (paymentId: string): Promise<unknown> => {
    if (!paymentId || typeof paymentId !== 'string') {
      throw new Error('Invalid payment ID');
    }

    try {
      const response = await fetch(`/api/payments/pi/${encodeURIComponent(paymentId)}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      });
      
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: Failed to fetch payment status`);
      }
      
      return await response.json();
      
    } catch (error) {
      logger.error('❌ Failed to get payment status:', error);
      throw error;
    }
  }, []);

  // ============================================
  // Utility Functions
  // ============================================

  const share = useCallback((title: string, message: string) => {
    if (sdkStatus !== 'available') {
      logger.warn('⚠️ Pi SDK not available for sharing');
      return;
    }

    const Pi = window.Pi;
    if (!Pi?.openShareDialog) {
      logger.warn('⚠️ Share dialog not available');
      return;
    }

    try {
      // Sanitize inputs
      const safeTitle = securityManager.current.sanitizeString(title);
      const safeMessage = securityManager.current.sanitizeString(message);
      
      Pi.openShareDialog(safeTitle, safeMessage);
      logger.log('📤 Share dialog opened');
    } catch (error) {
      logger.error('❌ Share failed:', error);
    }
  }, [sdkStatus]);

  const openShareDialog = share;

  // ============================================
  // Context Value
  // ============================================

  const value: PiContextType = {
    // Status
    sdkStatus,
    isAvailable: sdkStatus === 'available',
    isInitialized: sdkStatus !== 'initializing',
    isSandbox: process.env.NEXT_PUBLIC_PI_SANDBOX === 'true',
    
    // User
    isAuthenticated,
    user,
    
    // Payments
    activePayment,
    paymentHistory,
    
    // Methods
    authenticate,
    logout,
    createPayment,
    getPaymentStatus,
    
    // Utils
    share,
    openShareDialog,
  };

  return (
    <PiContext.Provider value={value}>
      {children}
    </PiContext.Provider>
  );
}

// ============================================
// Custom Hook
// ============================================

export function usePi() {
  const context = useContext(PiContext);
  
  if (!context) {
    throw new Error('usePi must be used within PiProvider');
  }
  
  return context;
}

// ============================================
// Helper Hooks
// ============================================

export function useIsPiAvailable() {
  const { isAvailable } = usePi();
  return isAvailable;
}

export function useIsPiAuthenticated() {
  const { isAuthenticated } = usePi();
  return isAuthenticated;
}

export function usePiUser() {
  const { user } = usePi();
  return user;
}

export function usePiPayment() {
  const { createPayment } = usePi();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const pay = useCallback(async (
    data: PiPaymentData,
    callbacks: PiPaymentCallbacks
  ) => {
    setIsLoading(true);
    setError(null);

    try {
      await createPayment(data, {
        ...callbacks,
        onError: (err, payment) => {
          setError(err);
          callbacks.onError(err, payment);
        },
      });
    } catch (err) {
      setError(err as Error);
      throw err;
    } finally {
      setIsLoading(false);
    }
  }, [createPayment]);

  const reset = useCallback(() => {
    setError(null);
    setIsLoading(false);
  }, []);

  return { pay, isLoading, error, reset };
}

// ============================================
// Export Types
// ============================================

export type { 
  PiUser, 
  PiPaymentData, 
  PiPaymentCallbacks, 
  PiPayment,
  PiSDKStatus,
  PiContextType, 
};
