// @vitest-environment jsdom
//
// PI-9: the provider exposed getPaymentStatus, which fetched
// `/api/payments/pi/<id>` - a route that does not exist, so the call could only
// ever 404. Nothing called it: PaymentFlow reads status through the callback it
// already has.
import { describe, it, expect, vi } from 'vitest';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { mount } from '../../../tests/render';
import { PiProvider, usePi } from './pi-provider';

function SurfaceProbe() {
  const pi = usePi();
  return <span>{Object.keys(pi).sort().join(',')}</span>;
}

describe('the provider surface', () => {
  it('does not expose a payment status fetch that has no route', async () => {
    const mounted = await mount(<PiProvider><SurfaceProbe /></PiProvider>);
    try {
      const keys = mounted.text().split(',');
      expect(keys).not.toContain('getPaymentStatus');
      // The rest of the payment surface is intact. (approve/complete are the
      // SDK's callbacks inside createPayment, not context members - the row's
      // "do not touch" list names them loosely.)
      expect(keys).toContain('createPayment');
      expect(keys).toContain('activePayment');
      expect(keys).toContain('paymentHistory');
    } finally {
      mounted.unmount();
    }
  });

  it('and no route was added to satisfy it', () => {
    expect(existsSync(join(process.cwd(), 'src/app/api/payments/pi/[id]/route.ts'))).toBe(false);
  });
});
