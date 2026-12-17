# Runbook

## Local setup and reset

1. Install Node.js 20.10+ and pnpm 9.15.4 (`corepack enable` can activate the pinned pnpm shim).
2. Run `pnpm install`.
3. Run `pnpm db:setup` to generate Prisma Client, push the SQLite schema, and seed demo records.
4. Run `pnpm dev`; the default demo OTP is `123456`.
5. Run `pnpm db:reset` to clear local data and restore the deterministic seed.

`pnpm e2e` prepares a separate `packages/db/prisma/e2e.db`: it upserts the normal demo seed, copies the SQLite file, resets and reseeds only the E2E copy, then starts Playwright against that copy. Test orders and signals therefore do not mutate the development database. On Windows in this project, use `scripts/pnpm-d.cmd e2e` so the runtime, browser, database files, caches, and reports remain under D:.

The seed includes two campus records, three hostels per campus, 40 restaurants with five menu items each, deterministic user/reward configuration, sample campus events, mess menus, and 56 days of meal-slot history for forecasting. No real student or Swiggy data is included.

## Health and diagnostics

`/healthz` reports process liveness. `/readyz` checks database access. `GET /api/metrics` exposes process uptime and memory totals for local diagnostics. `GET /api/v1/ops/metrics` exposes order economics and is restricted to `SWIGGY_OPS`. Logs include request IDs; never log OTPs, JWTs, or private order payloads.

## Database provider

SQLite uses `packages/db/prisma/schema.prisma`. PostgreSQL can use the same models because the schema avoids provider-specific native column types; switch the datasource provider and `DATABASE_URL` for a deployment migration, then validate and generate Prisma Client against PostgreSQL. Docker Compose includes a `postgres` profile for local integration. Always back up production data before migrations.

## Scheduler

Jobs run in-process and are not a distributed queue. A multi-instance deployment must elect a single scheduler or replace `JobRunner` with a durable queue. Cart transitions are guarded with a version number and must be committed transactionally.
