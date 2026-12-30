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

## 2. Row-level security with no policies, plus a verification role (AUTH-3)

No table in `public` has RLS today, and the app connects as the owner, so Prisma
bypasses policies by design. The point of enabling RLS with **no policies** is
that the default becomes deny for every role except the owner: anything that
reaches the database with a lesser role - a leaked connection string used with a
restricted user, an anon key if one is ever added - reads nothing.

```sql
DO $$
DECLARE t text;
BEGIN
  FOR t IN
    SELECT tablename FROM pg_tables WHERE schemaname = 'public'
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY;', t);
  END LOOP;
END $$;

CREATE ROLE va_anon NOLOGIN;
GRANT USAGE ON SCHEMA public TO va_anon;
-- No table grants: USAGE on the schema is what lets a role try, and with RLS on
-- and no policy the attempt reads nothing.
```

Not applied here because it is a schema change that touches every table at once,
and because it needs one decision from the owner first: whether anything besides
the app ever connects to this database with a non-owner role. The auth lane found
no supabase host or anon key in the client bundle, which is the check the row
asked for, so nothing in the app depends on a lesser role today.

The test is `tests/db/rls-deny.test.ts` (written, never executed - it needs the
throwaway Postgres): it sets `ROLE va_anon`, asserts a read of `"User"` fails or
returns zero rows, and asserts the owner's own connection still reads its rows.

## 3. Drop the dead `User.piAccessToken` column (AUTH-10)

`prisma/schema.prisma:31` declares `piAccessToken String?`. Nothing reads it and
nothing writes it: the Pi access token is held in the session, not on the user
row. A column that exists is a column someone will eventually fill, and a live
Pi access token in a database column is a credential at rest for no reason.

```sql
ALTER TABLE "User" DROP COLUMN "piAccessToken";
```

Not applied here because it drops a column on production data. `grep -rn
piAccessToken src/ prisma/` returns the schema line and the generated client
only, so nothing in the app reads it. What breaks if the column is dropped while
a row still holds a token: nothing in the app - there is no reader to break - and
the value is destroyed, so if a Pi access token was ever written there by an
older build or by hand, it is gone with no way to recover it. A live Pi token
that nobody reads is still a credential at rest, which is the argument for
dropping it; the cost of being wrong is that someone's stored token disappears
rather than being rotated. Read the column first if that matters
(`SELECT count(*) FROM "User" WHERE "piAccessToken" IS NOT NULL;`), and drop it
in the same migration that reports the count. The check before applying: if any row holds
a value, that value is dead already - the app has never written it.

The test is `tests/db/user-columns.test.ts` (written, never executed): it asks
`information_schema.columns` for the column and asserts zero rows, and
`npx prisma validate` runs beside it.
