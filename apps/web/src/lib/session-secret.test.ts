import { describe, expect, it } from "vitest";
import { readSessionSecret } from "./session-secret";

describe("session signing secret", () => {
  it("creates a process-local secret in development", () => {
    const first = readSessionSecret({ NODE_ENV: "development" });
    expect(first).toHaveLength(32);
    expect(readSessionSecret({ NODE_ENV: "development" })).toEqual(first);
  });

  it("requires a strong configured secret in production", () => {
    expect(() => readSessionSecret({ NODE_ENV: "production" })).toThrow(/JWT_SECRET/);
    expect(() => readSessionSecret({ NODE_ENV: "production", JWT_SECRET: "short" })).toThrow(/32 characters/);
    expect(readSessionSecret({ NODE_ENV: "production", JWT_SECRET: "a".repeat(32) })).toHaveLength(32);
  });
});