import path from "node:path";
import { randomBytes } from "node:crypto";
import { defineConfig, devices } from "@playwright/test";

const databaseFile = path.resolve("packages/db/prisma/e2e.db").replace(/\\/g, "/");
const databaseUrl = process.env.DATABASE_URL ?? `file:${databaseFile}`;
process.env.DATABASE_URL = databaseUrl;
process.env.PLAYWRIGHT_BROWSERS_PATH ??= path.resolve(".playwright-browsers");

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: process.env.CI ? "github" : "list",
  timeout: 120_000,
  expect: { timeout: 10_000 },
  use: {
    ...devices["Desktop Chrome"],
    baseURL: "http://localhost:3100",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: {
    command: "node apps/web/scripts/start-e2e-server.mjs",
    url: "http://localhost:3100/healthz",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: {
      DATABASE_URL: databaseUrl,
      JWT_SECRET: process.env.JWT_SECRET || randomBytes(32).toString("base64url"),
      SWIGGY_MCP_MODE: "mock",
      NODE_ENV: "development",
    },
  },
});
