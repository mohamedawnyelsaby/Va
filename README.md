# Va Travel

Va Travel is an English- and Arabic-language travel web application built with Next.js.

Only English and Arabic locales are routed (`/en` and `/ar`). Other translation bundles remain in the repository but are not exposed as locale routes; unsupported locale routes return not found.

## Current state

- Hotels are the only configured booking vertical. No real hotel listings are currently
  available. The catalogue and booking APIs are gated until supplier-backed inventory
  exists; no hotel booking can be created or completed today.
- A city directory page is implemented. It displays city records returned by its API and
  may be empty when no records are available.
- Restaurant and attraction pages are disabled and return not-found responses. Supplier
  and checkout support for those verticals is not implemented.
- Pi Network is the only configured sign-in method. Pi payment integration is present
  in the code for hotel checkout, but it cannot be used while bookings are gated.
- Cashback and rewards are disabled. The app has no active carbon-tracking feature.
- Logy is an AI trip-planning chat. Its API can use Gemini and fall back to OpenAI when
  configured; it does not search for or return hotel inventory.

## Technology

- Next.js App Router, React, and TypeScript
- PostgreSQL with Prisma ORM
- NextAuth.js sessions with Pi Network as the only sign-in provider
- Tailwind CSS is configured and used in a few components. Most styling uses inline
  styles and `globals.css`; the repository also contains nine CSS Modules.
- Vitest for tests

## Local development

Configure a local PostgreSQL database and application settings before running
database-backed pages. Then install dependencies and start the development server:

```bash
npm install
npm run dev
```

Useful checks and scripts:

```bash
npm run lint
npx tsc --noEmit
npm run test
npm run build
```

The CI workflow runs linting, type checking, tests, and a production build for pull
requests and pushes to `main`.

## Project layout

- `src/app/[locale]` — localized pages
- `src/app/api` — API route handlers
- `src/components` — shared UI and providers
- `src/lib` — application logic and integrations
- `prisma` — database schema and seed data

## License

MIT. See [LICENSE](LICENSE).
