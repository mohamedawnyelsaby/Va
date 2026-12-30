// src/lib/pi-network/host-network.ts
//
// PI-7: one decision for "which Pi network is this host".
//
// The same two-host list existed twice - in src/lib/security/deployment.ts (which
// refuses dev routes on mainnet) and in src/app/api/health/route.ts (which reports
// it publicly) - with a comment in each telling the next person to keep them
// identical. Two copies of a security decision drift.
//
// The hosts come from the environment now, so a new deployment is a variable
// rather than a code change: PI_MAINNET_HOSTS and PI_TESTNET_HOSTS, comma
// separated. The defaults are the two hosts that were hardcoded, so an unset
// variable behaves exactly as before.
//
// A `*.pinet.com` host resolves to PI_DEFAULT_NETWORK: Pi serves a verified app
// from its own domain, and that host is not in either list. What Pi actually
// serves after domain verification is the half of PI-7 no repository can show;
// the health route reports the resolved network, so a wrong default is visible
// in one request instead of guessed at here.

export type PiNetwork = 'mainnet' | 'testnet';

const DEFAULT_MAINNET_HOSTS = 'va-mainnet.vercel.app';
const DEFAULT_TESTNET_HOSTS = 'va-pied.vercel.app';

function hostList(raw: string | undefined, fallback: string): string[] {
  return (raw ?? fallback)
    .split(',')
    .map((host) => host.trim().toLowerCase())
    .filter(Boolean);
}

function bareHost(host: string | null | undefined): string | null {
  if (!host) {return null;}
  const bare = host.split(':')[0].trim().toLowerCase();
  return bare || null;
}

/** The Pi network a request host belongs to, or null when it is not a known host. */
export function networkForHost(host: string | null | undefined): PiNetwork | null {
  const bare = bareHost(host);
  if (!bare) {return null;}
  if (hostList(process.env.PI_MAINNET_HOSTS, DEFAULT_MAINNET_HOSTS).includes(bare)) {return 'mainnet';}
  if (hostList(process.env.PI_TESTNET_HOSTS, DEFAULT_TESTNET_HOSTS).includes(bare)) {return 'testnet';}
  // Pi's own app domain: a verified app is served from a *.pinet.com host, which
  // is in neither list, so it takes the deployment's declared default.
  if (bare === 'pinet.com' || bare.endsWith('.pinet.com')) {
    return process.env.PI_DEFAULT_NETWORK === 'testnet' ? 'testnet' : 'mainnet';
  }
  return null;
}

/** Every host this deployment knows about, for a report that names them. */
export function knownHosts(): { mainnet: string[]; testnet: string[] } {
  return {
    mainnet: hostList(process.env.PI_MAINNET_HOSTS, DEFAULT_MAINNET_HOSTS),
    testnet: hostList(process.env.PI_TESTNET_HOSTS, DEFAULT_TESTNET_HOSTS),
  };
}
