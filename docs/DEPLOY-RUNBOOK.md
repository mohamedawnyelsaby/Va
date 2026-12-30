# Deploy runbook: 0003_drop_pi_access_token

This is the procedure for the one migration that is not in `prisma/migrations/`.
It is a document until it has been run, so CI runs it: the `rehearsal` job builds
a throwaway database the old way (schema applied, no `_prisma_migrations` table),
then runs every SQL block in this file, in the order they appear, with
`scripts/rehearse-runbook.mjs`, and prints the output of each step including the
verification queries and the rollback.

The script reads the blocks out of this file, so the procedure that runs is the
procedure written here. Editing a block edits the rehearsal.

## When this may run

Only when both of these are true:

1. The release that removes `piAccessToken` from `prisma/schema.prisma` is live,
   so no instance of the previous build is serving. The previous build's
   generated client names the column in every full-row `User` write, and its Pi
   sign-in upserts are among them: dropping the column under it fails sign-in for
   everyone until those instances are gone.
2. Rollback to the previous build is no longer possible, because this step is
   what makes it impossible.

If either is false, stop. Nothing here is reversible in the sense that matters:
the column's values are destroyed.

## Step 1: preflight, the count and the column

Run this first and read the numbers. `holders` must be 0. A non-zero count means
this deploy throws away values that were written by an older build or by hand;
read them with `SELECT id, "piAccessToken" FROM "User" WHERE "piAccessToken" IS
NOT NULL;` and decide deliberately before continuing.

```sql
SELECT count(*) AS holders FROM "User" WHERE "piAccessToken" IS NOT NULL;
SELECT count(*) AS column_present FROM information_schema.columns
 WHERE table_name = 'User' AND column_name = 'piAccessToken';
```

Expected: `holders` 0, `column_present` 1.

## Step 2: drop the column

The same SQL as `docs/pending-migrations/0003_drop_pi_access_token/migration.sql`,
including its notice. It does not abort on a non-zero count: a deploy that stops
on a dead column blocks every migration after it, and the values are unusable
either way.

```sql
DO $$
DECLARE
  holders bigint;
BEGIN
  SELECT count(*) INTO holders FROM "User" WHERE "piAccessToken" IS NOT NULL;
  RAISE NOTICE 'AUTH-10: % row(s) still hold a piAccessToken; this migration drops the column and destroys them', holders;
END $$;

ALTER TABLE "User" DROP COLUMN "piAccessToken";
```

Expected: `NOTICE: AUTH-10: 0 row(s) still hold a piAccessToken; ...` and
`ALTER TABLE`.

## Step 3: verify the column is gone

```sql
SELECT count(*) AS column_present FROM information_schema.columns
 WHERE table_name = 'User' AND column_name = 'piAccessToken';
```

Expected: `column_present` 0.

## Step 4: verify a full-row read still works

The point of the drop is that no query names the column any more. A full-row
select is what a Prisma client without an explicit `select` sends.

```sql
SELECT count(*) AS users_readable FROM "User";
```

Expected: one row, no error. A query error here means a reader still names the
column and the release is not the one this step was written for.

## Step 5: rollback

The column comes back empty. Its values are not recoverable, which is why step 1
is a decision point rather than a formality.

```sql
ALTER TABLE "User" ADD COLUMN "piAccessToken" TEXT;
```

## Step 6: verify the rollback

```sql
SELECT is_nullable, data_type FROM information_schema.columns
 WHERE table_name = 'User' AND column_name = 'piAccessToken';
SELECT count(*) AS holders_after_rollback FROM "User" WHERE "piAccessToken" IS NOT NULL;
```

Expected: `is_nullable` YES, `data_type` text, `holders_after_rollback` 0.

## After the drop

Move `docs/pending-migrations/0003_drop_pi_access_token/` into `prisma/migrations/`
in a release that has already done the drop, or leave the directory as the record
that it ran. Either way, the `_prisma_migrations` row for it must exist before
the next `prisma migrate deploy`, or the deploy will try to run it a second time
and fail on the missing column.
