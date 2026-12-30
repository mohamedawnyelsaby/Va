-- AUTH-10: drop the dead "User"."piAccessToken" column.
--
-- NOT APPLIED, AND DELIBERATELY OUTSIDE prisma/migrations. The owner left the
-- AUTH-10 decision to the main agent, which approved it on 30 December 2026. It
-- ran once through `prisma migrate deploy` on the CI Postgres, and was then moved
-- here because it cannot ship with the code that removes the field (B1).
--
-- Why it has to wait: `main` still declares `piAccessToken`, and its Pi sign-in
-- upserts (src/lib/auth/options.ts, src/app/api/auth/pi/verify/route.ts) carry no
-- `select`, so the old generated client puts the dropped column in its RETURNING
-- list. Dropping the column while an instance of the previous build is still
-- serving makes Pi sign-in fail for everyone until the old instances are gone.
-- Ship order: the release that removes the field from schema.prisma goes live
-- first, rollback to the previous build stops being possible, and only then does
-- this file move back into prisma/migrations and get deployed.
--
-- This migration ships WITH the removal of `piAccessToken String?` from
-- prisma/schema.prisma, in the same commit. Dropping the column on its own
-- breaks every query that reads a User row without an explicit `select`: Prisma
-- selects every scalar field of the model, so a client generated from a schema
-- that still declares the field sends `SELECT ... "piAccessToken"` and Postgres
-- answers `column User.piAccessToken does not exist`. The schema line and this
-- migration go together, or the app stops reading users.
--
-- The count first. The column is dead: nothing in src/, scripts/ or tests/ reads
-- or writes it (the Pi access token lives in the session, not on the user row),
-- so a value still sitting in it was written by an older build or by hand and
-- has no reader. Dropping the column destroys those values with no way to
-- recover them and nothing to rotate, because nothing knows the token is there.
-- The block below prints the count into the `prisma migrate deploy` output
-- before the drop. Expected count: 0.
--
-- IF THE COUNT IS NOT 0, that run is throwing values away. Read them first with
--   SELECT id, "piAccessToken" FROM "User" WHERE "piAccessToken" IS NOT NULL;
-- and decide deliberately before the deploy. This migration does not abort on a
-- non-zero count: a deploy that stops on a dead column blocks every migration
-- after it, and the values are unusable either way. If stopping is what you
-- want, change the RAISE NOTICE below to RAISE EXCEPTION.
DO $$
DECLARE
  holders bigint;
BEGIN
  SELECT count(*) INTO holders FROM "User" WHERE "piAccessToken" IS NOT NULL;
  RAISE NOTICE 'AUTH-10: % row(s) still hold a piAccessToken; this migration drops the column and destroys them', holders;
END $$;

ALTER TABLE "User" DROP COLUMN "piAccessToken";
