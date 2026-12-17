export type McpErrorCode = "TIMEOUT" | "UNAVAILABLE" | "OUT_OF_STOCK" | "PRICE_CHANGED" | "RESTAURANT_CLOSED" | "CIRCUIT_OPEN" | "INVALID_RESPONSE" | "REMOTE_ERROR";

export class McpError extends Error {
  constructor(readonly code: McpErrorCode, message: string, readonly retryable: boolean, readonly details?: unknown) {
    super(message);
    this.name = "McpError";
  }
}
