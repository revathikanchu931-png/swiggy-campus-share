import { spawn } from "node:child_process";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const appDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const nextCli = path.join(appDirectory, "node_modules", "next", "dist", "bin", "next");
const server = spawn(process.execPath, [nextCli, "dev", "--hostname", "localhost", "--port", "3100"], {
  cwd: appDirectory,
  env: { ...process.env, CAMPUS_SHARE_NEXT_DIST_DIR: ".next-e2e" },
  stdio: "inherit",
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => server.kill(signal));
}

server.on("exit", (code, signal) => {
  process.exitCode = code ?? (signal ? 1 : 0);
});
