import { resilientCall, CircuitBreaker, type ResilienceConfig } from "./resilience.js";
import type { SwiggyMcpClient } from "./client.js";
import { toolSchemas, type ToolName } from "./client.js";
import {
  BuildCartOutputSchema, CancelOrderOutputSchema, EstimateFeesOutputSchema, GetMenuOutputSchema,
  GetOrderStatusOutputSchema, PlaceOrderOutputSchema, SearchRestaurantsOutputSchema, ServiceabilityOutputSchema,
} from "./schemas.js";

const defaultConfig: ResilienceConfig = { timeoutMs: 4000, maxRetries: 2, baseDelayMs: 100, failureThreshold: 5, resetAfterMs: 30_000 };

export class ResilientSwiggyMcpClient implements SwiggyMcpClient {
  private readonly breaker: CircuitBreaker;
  constructor(private readonly inner: SwiggyMcpClient, private readonly config: ResilienceConfig = defaultConfig) {
    this.breaker = new CircuitBreaker(config.failureThreshold, config.resetAfterMs);
  }

  private async call(name: ToolName, invoke: () => Promise<unknown>, idempotent: boolean): Promise<unknown> {
    return resilientCall(name, () => invoke(), idempotent, this.config, this.breaker);
  }

  async searchRestaurants(input: Parameters<SwiggyMcpClient["searchRestaurants"]>[0]) {
    toolSchemas.searchRestaurants.input.parse(input);
    return SearchRestaurantsOutputSchema.parse(await this.call("searchRestaurants", () => this.inner.searchRestaurants(input), true));
  }
  async getMenu(input: Parameters<SwiggyMcpClient["getMenu"]>[0]) {
    toolSchemas.getMenu.input.parse(input);
    return GetMenuOutputSchema.parse(await this.call("getMenu", () => this.inner.getMenu(input), true));
  }
  async buildCart(input: Parameters<SwiggyMcpClient["buildCart"]>[0]) {
    toolSchemas.buildCart.input.parse(input);
    return BuildCartOutputSchema.parse(await this.call("buildCart", () => this.inner.buildCart(input), true));
  }
  async estimateFees(input: Parameters<SwiggyMcpClient["estimateFees"]>[0]) {
    toolSchemas.estimateFees.input.parse(input);
    return EstimateFeesOutputSchema.parse(await this.call("estimateFees", () => this.inner.estimateFees(input), true));
  }
  async placeOrder(input: Parameters<SwiggyMcpClient["placeOrder"]>[0]) {
    toolSchemas.placeOrder.input.parse(input);
    return PlaceOrderOutputSchema.parse(await this.call("placeOrder", () => this.inner.placeOrder(input), false));
  }
  async getOrderStatus(input: Parameters<SwiggyMcpClient["getOrderStatus"]>[0]) {
    toolSchemas.getOrderStatus.input.parse(input);
    return GetOrderStatusOutputSchema.parse(await this.call("getOrderStatus", () => this.inner.getOrderStatus(input), true));
  }
  async cancelOrder(input: Parameters<SwiggyMcpClient["cancelOrder"]>[0]) {
    toolSchemas.cancelOrder.input.parse(input);
    return CancelOrderOutputSchema.parse(await this.call("cancelOrder", () => this.inner.cancelOrder(input), false));
  }
  async getServiceability(input: Parameters<SwiggyMcpClient["getServiceability"]>[0]) {
    toolSchemas.getServiceability.input.parse(input);
    return ServiceabilityOutputSchema.parse(await this.call("getServiceability", () => this.inner.getServiceability(input), true));
  }
}
