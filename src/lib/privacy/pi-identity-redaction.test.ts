// @vitest-environment node
//
// A5. Deleting an account cascades user -> SecurityLog/AuditLog with
// onDelete: SetNull, so the rows survive with userId = null. The Pi identity
// they carry in their JSON (auditLog.changes.uid/.username,
// securityLog.metadata.username) survived with them: the settings page promised
// deletion while the person's Pi identity stayed in the audit tables.
//
// The redaction keeps the row useful — action, entity, timestamp, ip and the
// rest of the payload stay — and scrubs only the identity values.
import { describe, it, expect } from 'vitest';
import { redactJsonValue, redactChanges, REDACTED } from '@/lib/privacy/pi-identity-redaction';

describe('redactJsonValue', () => {
  it('replaces the Pi username and uid and keeps the rest of the record', () => {
    const { value, changed } = redactJsonValue({
      username: 'pioneer_9f2',
      uid: 'pi-uid-123',
      verifiedAt: '2026-12-28T09:00:00.000Z',
    });

    expect(changed).toBe(true);
    expect(value).toEqual({
      username: REDACTED,
      uid: REDACTED,
      verifiedAt: '2026-12-28T09:00:00.000Z',
    });
  });

  it('reaches an identity nested in the payload', () => {
    const { value } = redactJsonValue({ requestId: 'r1', user: { piUsername: 'pioneer_9f2' } });

    expect(value).toEqual({ requestId: 'r1', user: { piUsername: REDACTED } });
  });

  it('leaves a record with no identity untouched and says so', () => {
    const original = { requestId: 'r1', verificationTime: 42 };
    const { value, changed } = redactJsonValue(original);

    expect(changed).toBe(false);
    expect(value).toEqual(original);
  });

  it('does not invent identity where there was none', () => {
    const { value } = redactJsonValue({ action: 'pi_verification_error', errorDetails: 'boom' });

    expect(value).toEqual({ action: 'pi_verification_error', errorDetails: 'boom' });
  });
});

describe('redactChanges', () => {
  it('scrubs the identity inside the stored JSON text and keeps the action payload', () => {
    const { value, changed } = redactChanges(
      JSON.stringify({ username: 'pioneer_9f2', uid: 'pi-uid-123', verifiedAt: '2026-12-28T09:00:00.000Z' })
    );

    expect(changed).toBe(true);
    expect(JSON.parse(value as string)).toEqual({
      username: REDACTED,
      uid: REDACTED,
      verifiedAt: '2026-12-28T09:00:00.000Z',
    });
  });

  it('returns a null or unparseable changes field unchanged rather than corrupting it', () => {
    expect(redactChanges(null)).toEqual({ value: null, changed: false });
    expect(redactChanges('not json')).toEqual({ value: 'not json', changed: false });
  });

  it('leaves a changes payload with no identity untouched', () => {
    const text = JSON.stringify({ event: 'payment_completed', processingTime: 12 });
    expect(redactChanges(text)).toEqual({ value: text, changed: false });
  });
});
