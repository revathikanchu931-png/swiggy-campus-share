import { NextResponse, type NextRequest } from "next/server";
import { McpError } from "@campus-share/mcp";
import { ZodError, type ZodType, type ZodTypeDef } from "zod";

export class ApiError extends Error {
  constructor(readonly status: number, readonly code: string, message: string, readonly details?: unknown) {
    super(message);
    this.name = "ApiError";
  }
}

export interface ApiContext { requestId: string }
type ApiHandler<C extends object> = (request: NextRequest, context: ApiContext & C) => Promise<unknown>;
const safeDetails = (error: ZodError): unknown => error.issues.map((issue) => ({ path: issue.path, code: issue.code, message: issue.message }));

export function api<C extends object = object>(handler: ApiHandler<C>): (request: NextRequest, routeContext?: C) => Promise<NextResponse> {
  return async (request, routeContext) => {
    const requestId = request.headers.get("x-request-id") ?? crypto.randomUUID();
    try {
      if (request.nextUrl.pathname.startsWith("/api/v1/")) rateLimit(`ip:${requestIp(request)}:${request.nextUrl.pathname}`, 120, 60_000);
      if (!["GET", "HEAD", "OPTIONS"].includes(request.method)) assertSameOrigin(request);
      const data = await handler(request, { ...(routeContext ?? {} as C), requestId });
      if (data instanceof Response) {
        data.headers.set("x-request-id", requestId);
        data.headers.set("cache-control", "no-store");
        return data as NextResponse;
      }
      return NextResponse.json({ data, requestId }, { headers: { "x-request-id": requestId, "cache-control": "no-store" } });
    } catch (error) {
      const mcpStatus = error instanceof McpError ? error.code === "OUT_OF_STOCK" || error.code === "PRICE_CHANGED" || error.code === "RESTAURANT_CLOSED" ? 409 : error.code === "TIMEOUT" || error.code === "UNAVAILABLE" || error.code === "CIRCUIT_OPEN" ? 503 : 502 : null;
      const apiError = error instanceof ApiError ? error : error instanceof ZodError ? new ApiError(400, "VALIDATION_ERROR", "Request validation failed", safeDetails(error)) : error instanceof McpError ? new ApiError(mcpStatus ?? 502, error.code, error.message, error.code === "OUT_OF_STOCK" || error.code === "PRICE_CHANGED" ? { reconfirmRequired: true } : null) : null;
      if (!apiError) console.error(JSON.stringify({ event: "api.error", requestId, message: error instanceof Error ? error.message : "Unknown error" }));
      const status = apiError?.status ?? 500;
      const body = { error: { code: apiError?.code ?? "INTERNAL_ERROR", message: apiError?.message ?? "An unexpected error occurred", details: apiError?.details ?? null, requestId } };
      return NextResponse.json(body, { status, headers: { "x-request-id": requestId, "cache-control": "no-store" } });
    }
  };
}

export async function readJson<TOutput, TDef extends ZodTypeDef, TInput>(request: Request, schema: ZodType<TOutput, TDef, TInput>): Promise<TOutput> {
  let body: unknown;
  try { body = await request.json() as unknown; } catch { throw new ApiError(400, "INVALID_JSON", "Request body must be valid JSON"); }
  const result = schema.safeParse(body);
  if (!result.success) throw new ApiError(400, "VALIDATION_ERROR", "Request validation failed", safeDetails(result.error));
  return result.data;
}

export function assertSameOrigin(request: Request): void {
  const origin = request.headers.get("origin");
  const requestOrigin = new URL(request.url).origin;
  if (origin && origin !== requestOrigin) throw new ApiError(403, "CSRF_REJECTED", "Request origin does not match this application");
  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite === "cross-site") throw new ApiError(403, "CSRF_REJECTED", "Cross-site mutation was rejected");
}

interface RateEntry { startedAt: number; count: number }
const rates = new Map<string, RateEntry>();
export function rateLimit(key: string, limit: number, windowMs: number, now = Date.now()): void {
  const previous = rates.get(key);
  if (!previous || now - previous.startedAt >= windowMs) {
    rates.set(key, { startedAt: now, count: 1 });
  } else if (previous.count >= limit) {
    throw new ApiError(429, "RATE_LIMITED", "Too many requests; try again shortly");
  } else {
    previous.count += 1;
  }
  if (rates.size > 5000) for (const [entryKey, entry] of rates) if (now - entry.startedAt >= windowMs * 2) rates.delete(entryKey);
}

export function requestIp(request: Request): string {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
}

