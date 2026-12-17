import { McpError } from "./errors.js";

export interface ResilienceConfig { timeoutMs: number; maxRetries: number; baseDelayMs: number; failureThreshold: number; resetAfterMs: number; random?: () => number; logger?: (entry: Record<string, unknown>) => void }

export class CircuitBreaker {
  private failures = 0;
  private openedAt: number | null = null;
  constructor(private readonly threshold: number, private readonly resetAfterMs: number, private readonly now = Date.now) {}
  get isOpen(): boolean {
    return this.openedAt !== null && this.now() - this.openedAt < this.resetAfterMs;
  }
  get isHalfOpen(): boolean { return this.openedAt !== null && !this.isOpen; }
  success(): void { this.failures = 0; this.openedAt = null; }
  failure(): void {
    this.failures += 1;
    if (this.failures >= this.threshold) this.openedAt = this.now();
  }
  assertAllowed(): void { if (this.isOpen) throw new McpError("CIRCUIT_OPEN", "MCP circuit breaker is open", true); }
}

export async function resilientCall<T>(operation: string, invoke: (signal: AbortSignal) => Promise<T>, idempotent: boolean, config: ResilienceConfig, breaker: CircuitBreaker): Promise<T> {
  const random = config.random ?? Math.random;
  const attempts = idempotent ? config.maxRetries + 1 : 1;
  let lastError: unknown;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    breaker.assertAllowed();
    const controller = new AbortController();
    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    const startedAt = Date.now();
    try {
      const timeout = new Promise<never>((_, reject) => {
        timeoutId = setTimeout(() => {
          controller.abort();
          reject(new McpError("TIMEOUT", `${operation} timed out`, true));
        }, config.timeoutMs);
      });
      const result = await Promise.race([invoke(controller.signal), timeout]);
      if (timeoutId) clearTimeout(timeoutId);
      breaker.success();
      config.logger?.({ event: "mcp.call", operation, outcome: "success", attempt, durationMs: Date.now() - startedAt });
      return result;
    } catch (error) {
      if (timeoutId) clearTimeout(timeoutId);
      lastError = controller.signal.aborted ? new McpError("TIMEOUT", `${operation} timed out`, true) : error;
      const retryable = lastError instanceof McpError ? lastError.retryable : true;
      config.logger?.({ event: "mcp.call", operation, outcome: "error", attempt, code: lastError instanceof McpError ? lastError.code : "UNKNOWN", durationMs: Date.now() - startedAt });
      if (!retryable || attempt === attempts - 1) break;
      await new Promise((resolve) => setTimeout(resolve, Math.floor(config.baseDelayMs * 2 ** attempt * (0.5 + random()))));
    }
  }
  breaker.failure();
  throw lastError;
}
