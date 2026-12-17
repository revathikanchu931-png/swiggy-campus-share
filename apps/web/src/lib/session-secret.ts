import { randomBytes } from "node:crypto";

interface SessionEnvironment {
  JWT_SECRET?: string;
  NODE_ENV?: string;
}

const localDevelopmentSecret = randomBytes(32);

export function readSessionSecret(environment: SessionEnvironment = process.env): Uint8Array {
  const configured = environment.JWT_SECRET?.trim();
  if (environment.NODE_ENV === "production" && (!configured || configured.length < 32)) {
    throw new Error("Set JWT_SECRET to at least 32 characters before starting in production");
  }
  return configured ? new TextEncoder().encode(configured) : localDevelopmentSecret.slice();
}