// @vitest-environment node
//
// The two helpers every log line goes through. They are what makes a log line
// safe to ship off the machine, so each rule they promise has a test here.
import { describe, it, expect, afterEach, vi } from 'vitest';
import { hashId, redactMessage, safeError } from '@/lib/log-redact';

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('hashId', () => {
  it('never contains the value it hashes', () => {
    const ip = '203.0.113.77';
    const tag = hashId(ip);
    expect(tag).not.toContain(ip);
    expect(tag).toMatch(/^[0-9a-f]{12}$/);
  });

  it('is stable, so one request can still be followed across log lines', () => {
    expect(hashId('pi_uid_123')).toBe(hashId('pi_uid_123'));
  });

  it('gives two different values two different tags', () => {
    expect(hashId('203.0.113.77')).not.toBe(hashId('203.0.113.78'));
  });

  it('is keyed: the same value under another secret is another tag', () => {
    vi.stubEnv('NEXTAUTH_SECRET', 'secret-one');
    const withOne = hashId('203.0.113.77');
    vi.stubEnv('NEXTAUTH_SECRET', 'secret-two');
    expect(hashId('203.0.113.77')).not.toBe(withOne);
  });

  it('keeps a missing value readable instead of hashing the word "unknown"', () => {
    expect(hashId(undefined)).toBe('unknown');
    expect(hashId(null)).toBe('unknown');
    expect(hashId('')).toBe('unknown');
    expect(hashId('unknown')).toBe('unknown');
  });
});

describe('safeError', () => {
  it('drops the Prisma invocation frame and the email address in its arguments', () => {
    const error = Object.assign(
      new Error(
        'Invalid `prisma.user.create()` invocation in\n' +
          '/app/src/app/api/user/route.ts:42:18\n\n' +
          'Argument `email`: Invalid value provided. Expected String, provided "victim@example.com".'
      ),
      { name: 'PrismaClientValidationError' }
    );

    const safe = safeError(error);
    const serialised = JSON.stringify(safe);

    expect(serialised).not.toContain('victim@example.com');
    expect(serialised).not.toContain('route.ts:42:18');
    expect(safe.name).toBe('PrismaClientValidationError');
  });

  it('keeps the error code, which is what a log line needs to be actionable', () => {
    const error = Object.assign(new Error('Unique constraint failed on the fields: (`email`)'), {
      name: 'PrismaClientKnownRequestError',
      code: 'P2002',
    });

    expect(safeError(error)).toMatchObject({ name: 'PrismaClientKnownRequestError', code: 'P2002' });
  });

  it('replaces a response body embedded in the message', () => {
    const error = new Error('create payment failed: {"uid":"5551234567","detail":"no wallet"}');
    const safe = safeError(error);

    expect(safe.message).not.toContain('5551234567');
    expect(safe.message).not.toContain('no wallet');
  });

  it('replaces anything long enough to be a token', () => {
    const token = 'a'.repeat(40);
    expect(safeError(new Error(`bad token ${token}`)).message).not.toContain(token);
  });

  it('caps the message length', () => {
    const safe = safeError(new Error('failed because '.repeat(60)));

    expect(safe.message.length).toBeLessThanOrEqual(201);
    expect(safe.message.endsWith('…')).toBe(true);
  });

  it('accepts a thrown string and a thrown non-error', () => {
    expect(safeError('plain failure')).toMatchObject({ name: 'string', message: 'plain failure' });
    expect(safeError(undefined).name).toBe('undefined');
  });
});

describe('redactMessage', () => {
  it('collapses a multi-line message to one log line', () => {
    expect(redactMessage('first\nsecond')).toBe('first second');
  });
});
