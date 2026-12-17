import { MockSwiggyMcpClient, RealSwiggyMcpClient, ResilientSwiggyMcpClient, type SwiggyMcpClient } from "@campus-share/mcp";

const globalMcp = globalThis as typeof globalThis & { campusMcp?: SwiggyMcpClient };

export function getMcpClient(): SwiggyMcpClient {
  if (globalMcp.campusMcp) return globalMcp.campusMcp;
  const timeoutMs = Number(process.env.SWIGGY_MCP_TIMEOUT_MS ?? 4000);
  const client = process.env.SWIGGY_MCP_MODE === "real"
    ? new RealSwiggyMcpClient({ endpoint: process.env.SWIGGY_MCP_ENDPOINT ?? "", timeoutMs, ...(process.env.SWIGGY_MCP_TOKEN ? { token: process.env.SWIGGY_MCP_TOKEN } : {}) })
    : new ResilientSwiggyMcpClient(new MockSwiggyMcpClient({ latencyMs: 35 }), { timeoutMs, maxRetries: 2, baseDelayMs: 75, failureThreshold: 5, resetAfterMs: 30_000 });
  globalMcp.campusMcp = client;
  return client;
}

