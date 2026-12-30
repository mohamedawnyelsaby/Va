# Schema proposals (not applied)

Changes to `prisma/schema.prisma` that a row named but that no row in this
treatment applies. Each needs its own migration, its own review, and the owner's
go-ahead, because a schema change lands on production data.

## 1. `@@unique([action, entityType, entityId])` on AuditLog (DATA-16)

The Pi webhook's duplicate guard is an atomic insert of an `pi_webhook_claimed`
row, and it is only atomic if the database refuses a second row with the same
key. Today the guard is serialised by `pg_advisory_xact_lock(hashtext(
"<payment>:<event>"))` inside the claim transaction, which works but costs a
round trip and only covers deliveries that go through that path.

A unique index on `(action, entityType, entityId)` would let the insert be the
whole guard: the second delivery gets P2002 and answers "Already processed"
without the lock. It is not applied here because:

- existing rows may already hold duplicate keys (any earlier double delivery),
  so the index would fail to build until those are cleaned;
- `entityId` is a plain text column, and other writers of `AuditLog` reuse
  `(action, entityType)` pairs with a non-unique `entityId` (audit entries per
  booking, per user), so the index would reject legitimate rows unless each
  action's key is reviewed first.

The route already catches P2002 and treats it as a duplicate, so applying the
index later needs no code change: it only removes the lock's cost.
