# Repository guide

## Commands

- `pnpm install` installs the workspace. On Windows when this repository is on D:, use `scripts/pnpm-d.cmd install` to keep Node, pnpm, caches, and package stores on D:. Run `scripts/bootstrap-d.ps1` once to install the verified portable runtime.
- `pnpm db:setup` generates Prisma Client, creates the SQLite database, and seeds deterministic demo data.
- `pnpm dev` starts the Next.js application at `http://localhost:3000`; use `scripts/pnpm-d.cmd dev` for the D:-only Windows runtime.
- `pnpm lint`, `pnpm typecheck`, `pnpm test`, and `pnpm e2e` are the quality gates. `pnpm audit:lighthouse` checks mobile performance/accessibility on the production build.
- `pnpm db:reset` recreates and reseeds the local database.
- `pnpm e2e:install` installs the browser needed for end-to-end tests under the project directory.
- `pnpm e2e` seeds a dedicated `packages/db/prisma/e2e.db`; it leaves the development database separate. On D:, use the `scripts/pnpm-d.cmd` launcher for this command.

## Architecture

- `apps/web`: Next.js App Router UI and REST/SSE route handlers.
- `packages/core`: dependency-light business rules and deterministic forecasting.
- `packages/mcp`: typed Swiggy MCP interface, mock, and configurable JSON-RPC transport.
- `packages/db`: Prisma schema, deterministic seed, and database access.
- `docs`: architecture decisions, operations, metrics, privacy, integration, and measured performance/accessibility notes.

## Conventions

- TypeScript is strict, with `noUncheckedIndexedAccess`; validate external data at boundaries with Zod.
- Money is integer paise. Persist timestamps in UTC and format user-facing timestamps in `Asia/Kolkata`.
- Keep business rules in pure functions under `packages/core`; use transactions and idempotency keys for money/order mutations.
- All default integrations are local and deterministic. Never invent Swiggy endpoints or require external API keys for the demo.
- Follow milestone gates in the product brief: lint, typecheck, and tests after each milestone; fix failures before proceeding.
- Add durable design choices to `docs/decisions.md` and keep this file current when commands or architecture change.
- Every protected API method is listed in the Playwright authorization matrix and OpenAPI document; keep those route catalogs aligned when adding handlers.

## Current setup notes

- The development database is SQLite. `packages/db/prisma/schema.prisma` uses portable scalar/JSON fields and application-level enum validation; PostgreSQL DDL compatibility is documented in `docs/runbook.md`.
- Install uses pnpm workspaces. Docker Compose includes a Postgres profile for integration work.


