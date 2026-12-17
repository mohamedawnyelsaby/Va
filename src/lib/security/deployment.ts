// src/lib/security/deployment.ts
//
// "Which deployment am I running in?" for routes that must never be reachable
// on the real, user-facing app.
//
// Why this is not a single env check: the guard used to be one value
// (NODE_ENV === 'production' for /api/seed, PI_SANDBOX === 'true' for the dev
// A2U route), so one unset or wrong variable silently turned a dev-only route
// back on. A production deployment is now recognised from ANY of several
// independent signals, and every one of them has to be absent for the
// deployment to count as a development one.
//
// Note that NODE_ENV alone is not enough to tell the two Pi deployments apart:
// the Pi TESTNET app is also deployed as a Vercel *production* build. That is
// why src/lib/config/validate-env.ts introduced APP_ENV=production as the
// explicit "this is the real mainnet deployment" switch, and why the testnet
// helper below asks for independent agreement instead of one flag.

type Env = Record<string, string | undefined>;

/**
 * Every signal present in `env` that says this is a production deployment.
 * Returned as text so a log line or a 403 body can name what tripped it
 * without exposing values (all of these are deployment markers, not secrets).
 */
export function productionSignals(env: Env = process.env): string[] {
  const signals: string[] = [];
  if (env.NODE_ENV === 'production') {signals.push('NODE_ENV=production');}
  if (env.APP_ENV === 'production') {signals.push('APP_ENV=production');}
  if (env.VERCEL_ENV === 'production') {signals.push('VERCEL_ENV=production');}
  const railway = env.RAILWAY_ENVIRONMENT_NAME ?? env.RAILWAY_ENVIRONMENT;
  if (railway === 'production') {signals.push('RAILWAY_ENVIRONMENT=production');}
  return signals;
}

/** True when any independent production signal is present. */
export function isProductionDeployment(env: Env = process.env): boolean {
  return productionSignals(env).length > 0;
}

/**
 * Which Pi network a hostname is registered for. Mirrors HOST_NETWORK in
 * src/app/api/health/route.ts (that route reports it publicly; this module
 * refuses on it). Keep the two lists identical.
 */
export const PI_HOST_NETWORKS: Record<string, 'testnet' | 'mainnet'> = {
  'va-pied.vercel.app': 'testnet',
  'va-mainnet.vercel.app': 'mainnet',
};

/** The Pi network a request host belongs to, or null for an unknown host. */
export function hostPiNetwork(host: string | null | undefined): 'testnet' | 'mainnet' | null {
  if (!host) {return null;}
  const bare = host.split(':')[0].trim().toLowerCase();
  return PI_HOST_NETWORKS[bare] ?? null;
}

/**
 * True only when the deployment proves it is the Pi TESTNET app, from facts
 * that were READ off the deployed app rather than inferred:
 *
 *  - PI_SANDBOX=true              the server talks to the testnet API
 *  - NEXT_PUBLIC_PI_SANDBOX=true  the Pi SDK in the browser runs in sandbox mode
 *  - the request host is the host registered for the testnet app
 *
 * Every one of these is observable on the running deployment (see
 * GET /api/health?pi=1). None of them is a guess about how a boot path
 * behaves, and one wrong value cannot open a testnet-only route on the
 * mainnet deployment: the flags and the hostname have to agree.
 *
 * Consequence worth knowing: a deployment reached on any other hostname --
 * a preview URL, localhost -- answers 404 here even with both flags set.
 */
export function isPiTestnetDeployment(env: Env = process.env, host?: string | null): boolean {
  return (
    env.PI_SANDBOX === 'true' &&
    env.NEXT_PUBLIC_PI_SANDBOX === 'true' &&
    hostPiNetwork(host) === 'testnet'
  );
}
