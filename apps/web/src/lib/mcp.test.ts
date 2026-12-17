import { afterEach, describe, expect, it, vi } from "vitest";

const mcpGlobal = globalThis as typeof globalThis & { campusMcp?: unknown };

afterEach(() => {
  delete mcpGlobal.campusMcp;
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("getMcpClient", () => {
  it("reuses the mock client in production so order state survives requests", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("SWIGGY_MCP_MODE", "mock");

    const { getMcpClient } = await import("./mcp.js");
    expect(getMcpClient()).toBe(getMcpClient());
  });
});
