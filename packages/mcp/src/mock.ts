import { McpError } from "./errors.js";
import type { SwiggyMcpClient } from "./client.js";
import {
  BuildCartInputSchema, BuildCartOutputSchema, CancelOrderInputSchema, CancelOrderOutputSchema,
  EstimateFeesInputSchema, EstimateFeesOutputSchema, GetMenuInputSchema, GetMenuOutputSchema,
  GetOrderStatusInputSchema, GetOrderStatusOutputSchema, PlaceOrderInputSchema, PlaceOrderOutputSchema,
  SearchRestaurantsInputSchema, SearchRestaurantsOutputSchema, ServiceabilityInputSchema,
  ServiceabilityOutputSchema, MenuItemSchema, RestaurantSchema,
} from "./schemas.js";

export type MockFailure = "TIMEOUT" | "OUT_OF_STOCK" | "PRICE_CHANGE" | "RESTAURANT_CLOSED";
export interface MockOptions { latencyMs?: number; now?: () => Date; failure?: (operation: string) => MockFailure | undefined }

const restaurants = Array.from({ length: 40 }, (_, index) => RestaurantSchema.parse({ id: `restaurant-${String(index + 1).padStart(2, "0")}`, name: `${["Dosa Corner", "Campus Biryani", "Green Bowl", "Wok Express"][index % 4]} ${index + 1}`, cuisines: index % 2 ? ["Indian", "Chinese"] : ["South Indian", "Indian"], rating: 4.1 + (index % 8) / 10, etaMinutes: 20 + index % 18, minimumPaise: index % 3 === 0 ? 30000 : 0, serviceable: true }));
const menu = restaurants.flatMap((restaurant, index) => ["Masala Dosa", "Paneer Wrap", "Veg Biryani", "Chicken Bowl", "Lemon Rice"].map((name, itemIndex) => MenuItemSchema.parse({ id: `${restaurant.id}-item-${itemIndex + 1}`, restaurantId: restaurant.id, name, pricePaise: 9000 + ((index * 131 + itemIndex * 397) % 16000), prepMinutes: 12 + ((index + itemIndex) % 15), category: itemIndex % 2 === 0 ? "MEAL" : "SNACK", veg: itemIndex !== 3, weightGrams: 300 + 50 * itemIndex, available: true })));

export class MockSwiggyMcpClient implements SwiggyMcpClient {
  private readonly orders = new Map<string, { status: "PLACED" | "PREPARING" | "PICKED_UP" | "DELIVERED" | "CANCELLED"; total: number; at: string }>();
  private readonly idempotentOrders = new Map<string, string>();
  constructor(private readonly options: MockOptions = {}) {}

  private async before(operation: string): Promise<void> {
    if ((this.options.latencyMs ?? 0) > 0) await new Promise((resolve) => setTimeout(resolve, this.options.latencyMs));
    const failure = this.options.failure?.(operation);
    if (failure === "TIMEOUT") throw new McpError("TIMEOUT", `${operation} timed out`, true);
    if (failure === "OUT_OF_STOCK") throw new McpError("OUT_OF_STOCK", "One or more items are no longer available", false);
    if (failure === "PRICE_CHANGE") throw new McpError("PRICE_CHANGED", "Menu price changed since this cart was built", false);
    if (failure === "RESTAURANT_CLOSED") throw new McpError("RESTAURANT_CLOSED", "Restaurant is currently closed", false);
  }

  async searchRestaurants(raw: Parameters<SwiggyMcpClient["searchRestaurants"]>[0]) {
    const input = SearchRestaurantsInputSchema.parse(raw); await this.before("searchRestaurants");
    const filtered = restaurants.filter((restaurant) => {
      const matchesQuery = !input.query || restaurant.name.toLowerCase().includes(input.query.toLowerCase()) || restaurant.cuisines.some((cuisine) => cuisine.toLowerCase().includes(input.query.toLowerCase()));
      const hasVegItems = !input.vegOnly || menu.some((item) => item.restaurantId === restaurant.id && item.veg);
      const matchesCuisine = !input.cuisine || restaurant.cuisines.includes(input.cuisine);
      return matchesQuery && hasVegItems && matchesCuisine;
    });
    return SearchRestaurantsOutputSchema.parse(filtered);
  }
  async getMenu(raw: Parameters<SwiggyMcpClient["getMenu"]>[0]) {
    const input = GetMenuInputSchema.parse(raw); await this.before("getMenu");
    return GetMenuOutputSchema.parse(menu.filter((item) => item.restaurantId === input.restaurantId && item.available));
  }
  async buildCart(raw: Parameters<SwiggyMcpClient["buildCart"]>[0]) {
    const input = BuildCartInputSchema.parse(raw); await this.before("buildCart");
    const unavailableItemIds = input.items.filter((line) => !menu.some((item) => item.id === line.itemId && item.restaurantId === input.restaurantId && item.available)).map((line) => line.itemId);
    const subtotalPaise = input.items.reduce((sum, line) => sum + (menu.find((item) => item.id === line.itemId)?.pricePaise ?? 0) * line.qty, 0);
    return BuildCartOutputSchema.parse({ subtotalPaise, itemCount: input.items.reduce((sum, line) => sum + line.qty, 0), unavailableItemIds, priceChanged: false });
  }
  async estimateFees(raw: Parameters<SwiggyMcpClient["estimateFees"]>[0]) {
    const input = EstimateFeesInputSchema.parse(raw); await this.before("estimateFees");
    const deliveryPaise = input.distanceKm > 5 ? 4500 : 3000;
    const platformPaise = 500;
    const packagingPaise = Math.ceil(input.subtotalPaise / 15_000) * 500;
    const taxPaise = Math.round((deliveryPaise + platformPaise + packagingPaise) * 0.05);
    return EstimateFeesOutputSchema.parse({ deliveryPaise, platformPaise, packagingPaise, taxPaise, totalPaise: input.subtotalPaise + deliveryPaise + platformPaise + packagingPaise + taxPaise });
  }
  async placeOrder(raw: Parameters<SwiggyMcpClient["placeOrder"]>[0]) {
    const input = PlaceOrderInputSchema.parse(raw); await this.before("placeOrder");
    let orderRef = this.idempotentOrders.get(input.idempotencyKey);
    if (!orderRef) {
      orderRef = `MOCK-${input.cartId}`;
      this.idempotentOrders.set(input.idempotencyKey, orderRef);
      this.orders.set(orderRef, { status: "PLACED", total: input.totalPaise, at: (this.options.now?.() ?? new Date()).toISOString() });
    }
    const order = this.orders.get(orderRef);
    if (!order) throw new McpError("UNAVAILABLE", "Mock order record was not found", false);
    return PlaceOrderOutputSchema.parse({ orderRef, status: order.status, placedAt: order.at });
  }
  async getOrderStatus(raw: Parameters<SwiggyMcpClient["getOrderStatus"]>[0]) {
    const input = GetOrderStatusInputSchema.parse(raw); await this.before("getOrderStatus");
    const order = this.orders.get(input.orderRef);
    if (!order) throw new McpError("UNAVAILABLE", "Order was not found", false);
    const currentStatus = order.status;
    const sequence = ["PLACED", "PREPARING", "PICKED_UP", "DELIVERED"] as const;
    const next = sequence[Math.min(sequence.indexOf(order.status as typeof sequence[number]) + 1, sequence.length - 1)] ?? "DELIVERED";
    order.status = next;
    return GetOrderStatusOutputSchema.parse({ orderRef: input.orderRef, status: currentStatus, updatedAt: (this.options.now?.() ?? new Date()).toISOString() });
  }
  async cancelOrder(raw: Parameters<SwiggyMcpClient["cancelOrder"]>[0]) {
    const input = CancelOrderInputSchema.parse(raw); await this.before("cancelOrder");
    const order = this.orders.get(input.orderRef);
    if (!order || order.status === "PICKED_UP" || order.status === "DELIVERED") return CancelOrderOutputSchema.parse({ cancelled: false, refundPaise: 0 });
    order.status = "CANCELLED";
    return CancelOrderOutputSchema.parse({ cancelled: true, refundPaise: order.total });
  }
  async getServiceability(raw: Parameters<SwiggyMcpClient["getServiceability"]>[0]) {
    const input = ServiceabilityInputSchema.parse(raw); await this.before("getServiceability");
    const restaurant = restaurants.find((entry) => entry.id === input.restaurantId);
    return ServiceabilityOutputSchema.parse({ serviceable: Boolean(restaurant), etaMinutes: restaurant?.etaMinutes ?? 0, reason: restaurant ? undefined : "Restaurant is outside campus service area" });
  }
}
