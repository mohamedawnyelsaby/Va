# Pending migrations

SQL that has been reviewed and approved but must not run yet.

Nothing in this directory is applied by `prisma migrate deploy`. A file moves back
into `prisma/migrations/` only when the condition named in its header is true.

## 0003_drop_pi_access_token

Approved (AUTH-10) and it has run on the CI Postgres. It waits here because the
release that removes `piAccessToken` from `schema.prisma` has to be live, and
rollback to the previous build impossible, before the column can go: the previous
build's client still names the column in every full-row `User` write, and its Pi
sign-in path is one of them.

While this file sits here, `prisma migrate diff` reports one difference between
the database and `schema.prisma` (the column exists, the model no longer declares
it). That is expected, not drift to chase: it is the gap this file closes later.
