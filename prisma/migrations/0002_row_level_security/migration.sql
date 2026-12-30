-- AUTH-3: row-level security on every table in `public`, with no policies.
--
-- Committed and applied. The owner left the AUTH-3 decision to the main agent,
-- which approved it on 30 December 2026; this
-- migration went in as ff7fc62. It has run on the CI Postgres, through
-- `prisma migrate deploy` in the test and e2e jobs, and on nothing else: no
-- database that holds real rows has applied it yet.
--
-- What it does: every table in `public` gets ROW LEVEL SECURITY enabled, and no
-- policy is created. With RLS on and no policy, Postgres denies every row to
-- every role that is not the table's owner, because there is nothing that
-- allows. The app is not affected: it connects as the owner (src/lib/db.ts), and
-- a table owner bypasses RLS unless the table is marked FORCE ROW LEVEL
-- SECURITY, which this migration deliberately does not do.
--
-- WHAT BREAKS IF A NON-OWNER ROLE EVER CONNECTS: that role reads nothing, from
-- any table. Not at connect time, and not with an error you can see in a health
-- check - every SELECT returns zero rows, and every INSERT or UPDATE without a
-- policy fails. A future feature that connects with an anon key, a reporting
-- user, a read-replica user, a support tool or a Supabase `anon` role will look
-- like an empty database rather than a permission problem, and the first person
-- to debug it will be looking at the wrong layer. So before such a role is
-- introduced: add policies for exactly the tables and commands it needs, in a
-- migration here, and give it the grants. Do not turn RLS off, and do not widen
-- this by adding a permissive policy "for now".
--
-- `va_anon` is the verification role the test uses (tests/db/rls-deny.test.ts).
-- It cannot log in (NOLOGIN) and holds USAGE on the schema but no table grants,
-- so it exists only to prove the deny. Creating a role needs CREATEROLE: on a
-- host whose migration user does not have it, drop the second DO block below and
-- let the test create the role for itself, which it already does, guarded.
--
-- Not covered by this migration: tables created later. RLS is per table, so a
-- new table is readable by a non-owner role until a migration like this one runs
-- for it. A later table therefore needs its own ENABLE ROW LEVEL SECURITY line.
DO $$
DECLARE
  t text;
BEGIN
  FOR t IN
    SELECT tablename FROM pg_tables WHERE schemaname = 'public'
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', t);
  END LOOP;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'va_anon') THEN
    CREATE ROLE va_anon NOLOGIN;
    GRANT USAGE ON SCHEMA public TO va_anon;
  END IF;
END $$;
