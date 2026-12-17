import { spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { createRequire } from "node:module";
import { access, mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(scriptDir, "..");
const tools = path.join(root, ".tools");
const temp = path.join(root, ".tmp");
const browserCache = path.resolve(process.env.PLAYWRIGHT_BROWSERS_PATH ?? path.join(root, ".playwright-browsers"));
const rootRequire = createRequire(path.join(root, "package.json"));
const webRequire = createRequire(path.join(root, "apps", "web", "package.json"));
const dbRequire = createRequire(path.join(root, "packages", "db", "package.json"));
const { chromium } = rootRequire("@playwright/test");
const { SignJWT, jwtVerify } = webRequire("jose");
const { PrismaClient } = dbRequire("@prisma/client");
const insideRoot = (file) => {
  const relative = path.relative(root, file);
  return relative === "" || (!path.isAbsolute(relative) && relative !== ".." && !relative.startsWith(`..${path.sep}`));
};
const percentage = (score) => Math.round((score ?? 0) * 100);

async function main() {
  if (!insideRoot(browserCache)) throw new Error(`Playwright browser cache must stay inside the D: project: ${browserCache}`);
  const chromePath = chromium.executablePath();
  const lighthouseCli = path.join(tools, "lighthouse", "node_modules", "lighthouse", "cli", "index.js");
  const nextCli = path.join(root, "apps", "web", "node_modules", "next", "dist", "bin", "next");
  const distBuildId = path.join(root, "apps", "web", ".next", "BUILD_ID");
  for (const file of [chromePath, lighthouseCli, nextCli, distBuildId]) {
    if (!insideRoot(path.resolve(file))) throw new Error(`Audit input must be on D:: ${file}`);
    await access(file);
  }
  await mkdir(temp, { recursive: true });
  const port = Number(process.env.LIGHTHOUSE_PORT ?? "3210");
  const baseUrl = `http://127.0.0.1:${port}`;
  const databaseFile = path.join(root, "packages", "db", "prisma", "dev.db").replace(/\\/g, "/");
  const databaseUrl = `file:${databaseFile}`;
  const jwtSecret = process.env.JWT_SECRET || randomBytes(32).toString("base64url");
  if (jwtSecret.length < 32) throw new Error("JWT_SECRET must contain at least 32 characters for the audit server");
  const prisma = new PrismaClient({ datasources: { db: { url: databaseUrl } } });
  let user;
  try {
    user = await prisma.user.findUnique({ where: { email: "student1@iitb.ac.in" }, select: { id: true, campusId: true, role: true, verified: true, hostelId: true } });
  } finally {
    await prisma.$disconnect();
  }
  if (!user?.verified || !user.hostelId) throw new Error("Seeded student1@iitb.ac.in with a hostel first by running db:setup");
  const token = await new SignJWT({ role: user.role, campusId: user.campusId })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(user.id)
    .setIssuer("campus-share")
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(new globalThis.TextEncoder().encode(jwtSecret));
  await jwtVerify(token, new globalThis.TextEncoder().encode(jwtSecret), { issuer: "campus-share" });
  const cookieHeader = `campus_session=${token}`;
  const headersFile = path.join(temp, "lighthouse-home-headers.json");
  await writeFile(headersFile, JSON.stringify({ Cookie: cookieHeader }), "utf8");

  const serverEnv = {
    ...process.env,
    NODE_ENV: "production",
    PORT: String(port),
    HOSTNAME: "127.0.0.1",
    DATABASE_URL: databaseUrl,
    JWT_SECRET: jwtSecret,
    SWIGGY_MCP_MODE: "mock",
    PLAYWRIGHT_BROWSERS_PATH: browserCache,
    NEXT_TELEMETRY_DISABLED: "1",
    TEMP: temp,
    TMP: temp,
    NODE_COMPILE_CACHE: path.join(temp, "node-compile-cache"),
  };
  delete serverEnv.CAMPUS_SHARE_NEXT_DIST_DIR;
  const server = spawn(process.execPath, [nextCli, "start", "apps/web", "--port", String(port)], { cwd: root, env: serverEnv, stdio: ["ignore", "pipe", "pipe"] });
  let serverLog = "";
  server.stdout.on("data", (chunk) => { serverLog = `${serverLog}${chunk}`.slice(-6000); });
  server.stderr.on("data", (chunk) => { serverLog = `${serverLog}${chunk}`.slice(-6000); });
  const serverExit = new Promise((resolve) => server.once("exit", (code) => resolve(code)));
  try {
    let ready = false;
    for (let attempt = 0; attempt < 90; attempt += 1) {
      if (server.exitCode !== null) throw new Error(`Production server exited early (${server.exitCode}): ${serverLog}`);
      try {
        const health = await globalThis.fetch(`${baseUrl}/healthz`, { signal: globalThis.AbortSignal.timeout(1500) });
        if (health.ok) { ready = true; break; }
      } catch { /* A refused connection means the production server is still starting. */ }
      await delay(1000);
    }
    if (!ready) throw new Error(`Production server did not become healthy: ${serverLog}`);
    const me = await globalThis.fetch(`${baseUrl}/api/v1/me`, { headers: { cookie: cookieHeader } });
    if (!me.ok) throw new Error(`Seeded student session failed (${me.status}): ${await me.text()}` + `\nProduction logs: ${serverLog}`);
    const home = await globalThis.fetch(`${baseUrl}/home`, { headers: { cookie: cookieHeader }, redirect: "manual" });
    if (home.status !== 200) throw new Error(`Authenticated home did not return 200 (${home.status}): ${await home.text()}`);

    const sharedEnv = { ...serverEnv, CHROME_PATH: chromePath };
    const routes = [
      { name: "landing", url: `${baseUrl}/`, headers: null },
      { name: "home", url: `${baseUrl}/home`, headers: headersFile },
    ];
    const results = [];
    for (const route of routes) {
      const reportPath = path.join(temp, `lighthouse-${route.name}.json`);
      const args = [
        lighthouseCli,
        route.url,
        "--quiet",
        "--form-factor=mobile",
        "--throttling-method=simulate",
        "--only-categories=performance,accessibility",
        "--chrome-flags=--headless --no-sandbox --disable-gpu --disable-dev-shm-usage",
        "--output=json",
        `--output-path=${reportPath}`,
        "--max-wait-for-load=45000",
      ];
      if (route.headers) args.push(`--extra-headers=${route.headers}`);
      const run = spawnSync(process.execPath, args, { cwd: root, env: sharedEnv, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
      if (run.error) throw run.error;
      if (run.status !== 0) throw new Error(`Lighthouse ${route.name} failed (${run.status}): ${run.stderr ?? ""}`);
      const report = JSON.parse(await readFile(reportPath, "utf8"));
      const scores = {
        performance: percentage(report.categories.performance?.score),
        accessibility: percentage(report.categories.accessibility?.score),
      };
      results.push({ route: route.name, url: route.url, scores, report: path.relative(root, reportPath) });
      process.stdout.write(`${route.name}: performance ${scores.performance}, accessibility ${scores.accessibility}\n`);
    }
    const summary = { measuredAt: new Date().toISOString(), lighthouseVersion: "13.8.0", formFactor: "mobile", results };
    await writeFile(path.join(temp, "lighthouse-summary.json"), `${JSON.stringify(summary, null, 2)}\n`, "utf8");
    const belowTarget = results.filter((entry) => entry.scores.performance < 90 || entry.scores.accessibility < 90);
    if (belowTarget.length > 0) throw new Error(`Performance/accessibility target (<90) on: ${belowTarget.map((entry) => entry.route).join(", ")}`);
  } finally {
    server.kill();
    await Promise.race([serverExit, delay(5000)]);
    await unlink(headersFile).catch(() => {});
  }
}

main().catch((error) => {
  process.stderr.write(`Lighthouse audit failed: ${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});



