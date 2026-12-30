// @vitest-environment node
//
// PI-3 and PI-2: what the app asks Pi to consent to.
//
// PI-3: `wallet_address` was requested at four call sites and read by nothing -
// the A2U target is User.piWalletId from the database. Asking for it is consent
// the person cannot see the point of.
//
// PI-2: the `payments` scope was requested unconditionally while the catalogue
// is closed, and the middleware refuses bookings and lists no hotels. A listing
// that cannot take a payment should not ask for payment permission.
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.cwd();

function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) {sourceFiles(path, out);}
    else if (/\.(ts|tsx)$/.test(entry) && !/\.test\.(ts|tsx)$/.test(entry)) {out.push(path);}
  }
  return out;
}

const files = sourceFiles(join(ROOT, 'src'));

describe('Pi scopes', () => {
  it('never asks for the wallet address', () => {
    const offenders = files.filter((f) => readFileSync(f, 'utf8').includes('wallet_address'));
    expect(offenders).toEqual([]);
  });

  it('asks for payments only where the catalogue can take one', () => {
    // The four authenticate() call sites pass the scope list from the provider
    // helper, so the decision lives in one place.
    const provider = readFileSync(join(ROOT, 'src/components/providers/pi-provider.tsx'), 'utf8');
    expect(provider).toContain('catalogueOpen');
    expect(provider).toContain("['username', 'payments']");
    expect(provider).toContain("['username']");

    // Sign-in and the wallet ask for whatever the provider decides; neither
    // names a scope list.
    for (const path of ['src/app/[locale]/auth/signin/page.tsx', 'src/app/[locale]/wallet/page.tsx']) {
      const text = readFileSync(join(ROOT, path), 'utf8');
      expect(text).not.toMatch(/authenticate\(\s*\[\s*'username'/);
    }

    // The payment surface names its own list, because it only mounts where a
    // payment is possible: it needs the scope whatever the flag says.
    const paymentFlow = readFileSync(join(ROOT, 'src/app/components/PaymentFlow.tsx'), 'utf8');
    expect(paymentFlow).toContain("authenticate(['username', 'payments'])");
    expect(paymentFlow).not.toContain('wallet_address');
  });
});
