import { copyFile, open } from "node:fs/promises";
import { Buffer } from "node:buffer";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const databaseDirectory = path.join(root, "packages", "db", "prisma");
const source = path.join(databaseDirectory, "dev.db");
const destination = path.join(databaseDirectory, "e2e.db");

const database = await open(source, "r");
try {
  const signature = Buffer.alloc(16);
  const { bytesRead } = await database.read(signature, 0, signature.length, 0);
  if (bytesRead !== signature.length || signature.toString("binary") !== "SQLite format 3\0") {
    throw new Error(`Development database is not a valid SQLite file: ${source}`);
  }
} finally {
  await database.close();
}

await copyFile(source, destination);
process.stdout.write(`Prepared isolated E2E database: ${path.relative(root, destination)}\n`);
