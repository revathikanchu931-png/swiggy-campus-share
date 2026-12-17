import { afterEach, describe, expect, it } from "vitest";
import { MockSwiggyMcpClient } from "./mock.js";
import { RealSwiggyMcpClient } from "./real.js";
import { CircuitBreaker, resilientCall } from "./resilience.js";
import { McpError } from "./errors.js";
import type { SwiggyMcpClient } from "./client.js";

const originalFetch = globalThis.fetch;
const now = new Date("2026-12-15T12:00:00.000Z");

async function clientContract(client: SwiggyMcpClient) {
  const restaurants = await client.searchRestaurants({ campusId: "campus-iitb", query: "Dosa", vegOnly: true });
  expect(restaurants.length).toBeGreaterThan(0);
  const menu = await client.getMenu({ restaurantId: "restaurant-01" });
  expect(menu.length).toBeGreaterThan(0);
  const cart = await client.buildCart({ restaurantId: "restaurant-01", items: [{ itemId: menu[0]!.id, qty: 2 }] });
  expect(cart.unavailableItemIds).toEqual([]);
  expect(cart.subtotalPaise).toBeGreaterThan(0);
  const fees = await client.estimateFees({ subtotalPaise: cart.subtotalPaise, participantCount: 2, distanceKm: 2 });
  expect(fees.totalPaise).toBeGreaterThanOrEqual(cart.subtotalPaise);
  const orderInput = { cartId: "cart-contract", restaurantId: "restaurant-01", totalPaise: fees.totalPaise, idempotencyKey: "contract-idempotency" };
  const first = await client.placeOrder(orderInput);
  const second = await client.placeOrder(orderInput);
  expect(first.orderRef).toBe(second.orderRef);
  expect((await client.getOrderStatus({ orderRef: first.orderRef })).status).toBe("PLACED");
  expect((await client.getServiceability({ campusId: "campus-iitb", restaurantId: "restaurant-01", lat: 19.1, lng: 72.9 })).serviceable).toBe(true);
  expect(await client.cancelOrder({ orderRef: first.orderRef, reason: "contract test" })).toHaveProperty("cancelled");
}

function installMcpFetch(): void {
  globalThis.fetch = async (_input, init) => {
    const body = JSON.parse(String(init?.body)) as { id: number; params: { name: string; arguments: Record<string, unknown> } };
    const input = body.params.arguments;
    let output: unknown;
    switch (body.params.name) {
      case "restaurants.search": output = [{ id: "restaurant-01", name: "Dosa Corner 1", cuisines: ["Indian", "South Indian"], rating: 4.2, etaMinutes: 24, minimumPaise: 0, serviceable: true }]; break;
      case "menu.get": output = [{ id: "restaurant-01-item-1", restaurantId: "restaurant-01", name: "Masala Dosa", pricePaise: 9000, prepMinutes: 12, category: "MEAL", veg: true, weightGrams: 300, available: true }]; break;
      case "cart.build": output = { subtotalPaise: 18000, itemCount: 2, unavailableItemIds: [], priceChanged: false }; break;
      case "fees.estimate": output = { deliveryPaise: 3000, platformPaise: 500, packagingPaise: 500, taxPaise: 200, totalPaise: Number(input.subtotalPaise) + 4200 }; break;
      case "order.place": output = { orderRef: "MCP-CART", status: "PLACED", placedAt: now.toISOString() }; break;
      case "order.status": output = { orderRef: String(input.orderRef), status: "PLACED", updatedAt: now.toISOString() }; break;
      case "order.cancel": output = { cancelled: true, refundPaise: 18000 }; break;
      case "serviceability.check": output = { serviceable: true, etaMinutes: 24 }; break;
      default: throw new Error(`Unexpected configured tool ${body.params.name}`);
    }
    return new Response(JSON.stringify({ jsonrpc: "2.0", id: body.id, result: { structuredContent: output, content: [] } }), { status: 200, headers: { "content-type": "application/json" } });
  };
}

afterEach(() => { globalThis.fetch = originalFetch; });

describe("Swiggy MCP contract", () => {
  it("is implemented by the deterministic local mock", async () => {
    await clientContract(new MockSwiggyMcpClient({ now: () => now }));
  });
  it("advances the mock tracking timeline through delivery", async () => {
    const client = new MockSwiggyMcpClient({ now: () => now });
    const order = await client.placeOrder({ cartId: "tracking-cart", restaurantId: "restaurant-01", totalPaise: 100, idempotencyKey: "tracking-key" });
    const statuses = [];
    for (let index = 0; index < 4; index += 1) statuses.push((await client.getOrderStatus({ orderRef: order.orderRef })).status);
    expect(statuses).toEqual(["PLACED", "PREPARING", "PICKED_UP", "DELIVERED"]);
  });
  it("runs unchanged against the configured JSON-RPC transport", async () => {
    installMcpFetch();
    const names = { searchRestaurants: "restaurants.search", getMenu: "menu.get", buildCart: "cart.build", estimateFees: "fees.estimate", placeOrder: "order.place", getOrderStatus: "order.status", cancelOrder: "order.cancel", getServiceability: "serviceability.check" } as const;
    await clientContract(new RealSwiggyMcpClient({ endpoint: "https://mcp.invalid.local", timeoutMs: 1000, toolNames: names }));
  });
  it("validates MCP JSON text content when structuredContent is absent", async () => {
    globalThis.fetch = async (_input, init) => {
      const body = JSON.parse(String(init?.body)) as { id: number };
      return new Response(JSON.stringify({ jsonrpc: "2.0", id: body.id, result: { content: [{ type: "text", text: "[]" }] } }), { status: 200 });
    };
    const client = new RealSwiggyMcpClient({ endpoint: "https://mcp.invalid.local", timeoutMs: 1000, toolNames: { searchRestaurants: "restaurants.search" } });
    expect(await client.searchRestaurants({ campusId: "campus" })).toEqual([]);
  });
});

describe("MCP resilience", () => {
  const config = { timeoutMs: 15, maxRetries: 1, baseDelayMs: 1, failureThreshold: 2, resetAfterMs: 100, random: () => 0 };
  it("retries idempotent calls and logs outcomes", async () => {
    let calls = 0;
    const logs: Record<string, unknown>[] = [];
    const result = await resilientCall("menu", async () => { calls += 1; if (calls === 1) throw new McpError("UNAVAILABLE", "retry", true); return "ok"; }, true, { ...config, logger: (entry) => logs.push(entry) }, new CircuitBreaker(2, 100));
    expect(result).toBe("ok");
    expect(calls).toBe(2);
    expect(logs).toHaveLength(2);
  });
  it("does not retry non-idempotent calls and times out even when the operation ignores abort", async () => {
    let calls = 0;
    const breaker = new CircuitBreaker(3, 100);
    await expect(resilientCall("placeOrder", async () => { calls += 1; throw new McpError("UNAVAILABLE", "failed", true); }, false, config, breaker)).rejects.toThrow(McpError);
    expect(calls).toBe(1);
    await expect(resilientCall("hung", async () => new Promise<string>(() => undefined), true, config, breaker)).rejects.toMatchObject({ code: "TIMEOUT" });
  });
  it("opens the circuit after repeated operation failures", async () => {
    const breaker = new CircuitBreaker(1, 1000);
    await expect(resilientCall("unavailable", async () => { throw new Error("offline"); }, true, { ...config, maxRetries: 0 }, breaker)).rejects.toThrow("offline");
    expect(() => breaker.assertAllowed()).toThrowError(/open/);
  });
});
