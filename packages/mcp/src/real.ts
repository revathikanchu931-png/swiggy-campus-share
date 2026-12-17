import { z } from "zod";
import { McpError } from "./errors.js";
import { resilientCall, CircuitBreaker } from "./resilience.js";
import { toolSchemas, type SwiggyMcpClient, type ToolName } from "./client.js";

interface JsonRpcResponse { jsonrpc: "2.0"; id: number; result?: unknown; error?: { code: number; message: string; data?: unknown } }
const RpcSchema = z.object({ jsonrpc: z.literal("2.0"), id: z.number().int(), result: z.unknown().optional(), error: z.object({ code: z.number(), message: z.string(), data: z.unknown().optional() }).optional() });

function extractToolOutput(result: unknown): unknown {
  if (typeof result !== "object" || result === null) return result;
  const toolResult = result as { structuredContent?: unknown; content?: unknown; isError?: unknown };
  if (toolResult.isError === true) throw new McpError("REMOTE_ERROR", "MCP tool reported an error", false, result);
  if (toolResult.structuredContent !== undefined) return toolResult.structuredContent;
  if (Array.isArray(toolResult.content)) {
    const textBlock = toolResult.content.find((block) => typeof block === "object" && block !== null && "text" in block && typeof block.text === "string");
    if (textBlock && typeof textBlock === "object" && "text" in textBlock) {
      const text = String(textBlock.text);
      try { return JSON.parse(text) as unknown; } catch { throw new McpError("INVALID_RESPONSE", "MCP tool returned text that is not JSON", false); }
    }
  }
  return result;
}

export interface RealClientConfig { endpoint: string; timeoutMs: number; toolNames?: Partial<Record<ToolName, string>>; token?: string; logger?: (entry: Record<string, unknown>) => void }

/** JSON-RPC MCP tools/call transport. Endpoint and tool names must come from deployment configuration. */
export class RealSwiggyMcpClient implements SwiggyMcpClient {
  private requestId = 0;
  private readonly breaker: CircuitBreaker;
  constructor(private readonly config: RealClientConfig) {
    if (!config.endpoint) throw new Error("SWIGGY_MCP_ENDPOINT must be configured for real MCP mode");
    this.breaker = new CircuitBreaker(5, 30_000);
  }

  private async call<K extends ToolName>(name: K, raw: unknown, idempotent: boolean): Promise<unknown> {
    const schema = toolSchemas[name];
    const input = schema.input.parse(raw);
    const configuredName = this.config.toolNames?.[name] ?? process.env[`SWIGGY_MCP_TOOL_${name.replace(/[A-Z]/g, (letter) => `_${letter}`).toUpperCase()}`];
    if (!configuredName) throw new Error(`MCP tool name for ${name} is not configured`);
    const id = ++this.requestId;
    return resilientCall(name, async (signal) => {
      const response = await fetch(this.config.endpoint, {
        method: "POST",
        headers: { "content-type": "application/json", ...(this.config.token ? { authorization: `Bearer ${this.config.token}` } : {}) },
        body: JSON.stringify({ jsonrpc: "2.0", id, method: "tools/call", params: { name: configuredName, arguments: input } }),
        signal,
      });
      if (!response.ok) throw new McpError("UNAVAILABLE", `MCP endpoint returned HTTP ${response.status}`, response.status >= 500);
      const parsed = RpcSchema.safeParse(await response.json() as JsonRpcResponse);
      if (!parsed.success) throw new McpError("INVALID_RESPONSE", "MCP endpoint returned invalid JSON-RPC", false, parsed.error.flatten());
      const body = parsed.data;
      if (body.error) throw new McpError("REMOTE_ERROR", body.error.message, body.error.code >= 500, body.error.data);
      return schema.output.parse(extractToolOutput(body.result));
    }, idempotent, { timeoutMs: this.config.timeoutMs, maxRetries: 2, baseDelayMs: 100, failureThreshold: 5, resetAfterMs: 30_000, ...(this.config.logger ? { logger: this.config.logger } : {}) }, this.breaker);
  }

  searchRestaurants(input: Parameters<SwiggyMcpClient["searchRestaurants"]>[0]) { return this.call("searchRestaurants", input, true) as ReturnType<SwiggyMcpClient["searchRestaurants"]>; }
  getMenu(input: Parameters<SwiggyMcpClient["getMenu"]>[0]) { return this.call("getMenu", input, true) as ReturnType<SwiggyMcpClient["getMenu"]>; }
  buildCart(input: Parameters<SwiggyMcpClient["buildCart"]>[0]) { return this.call("buildCart", input, true) as ReturnType<SwiggyMcpClient["buildCart"]>; }
  estimateFees(input: Parameters<SwiggyMcpClient["estimateFees"]>[0]) { return this.call("estimateFees", input, true) as ReturnType<SwiggyMcpClient["estimateFees"]>; }
  placeOrder(input: Parameters<SwiggyMcpClient["placeOrder"]>[0]) { return this.call("placeOrder", input, false) as ReturnType<SwiggyMcpClient["placeOrder"]>; }
  getOrderStatus(input: Parameters<SwiggyMcpClient["getOrderStatus"]>[0]) { return this.call("getOrderStatus", input, true) as ReturnType<SwiggyMcpClient["getOrderStatus"]>; }
  cancelOrder(input: Parameters<SwiggyMcpClient["cancelOrder"]>[0]) { return this.call("cancelOrder", input, false) as ReturnType<SwiggyMcpClient["cancelOrder"]>; }
  getServiceability(input: Parameters<SwiggyMcpClient["getServiceability"]>[0]) { return this.call("getServiceability", input, true) as ReturnType<SwiggyMcpClient["getServiceability"]>; }
}
