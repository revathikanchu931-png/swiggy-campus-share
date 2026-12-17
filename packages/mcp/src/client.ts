import type { z } from "zod";
import {
  BuildCartInputSchema, BuildCartOutputSchema, CancelOrderInputSchema, CancelOrderOutputSchema,
  EstimateFeesInputSchema, EstimateFeesOutputSchema, GetMenuInputSchema, GetMenuOutputSchema,
  GetOrderStatusInputSchema, GetOrderStatusOutputSchema, PlaceOrderInputSchema, PlaceOrderOutputSchema,
  SearchRestaurantsInputSchema, SearchRestaurantsOutputSchema, ServiceabilityInputSchema,
  ServiceabilityOutputSchema,
} from "./schemas.js";

export interface SwiggyMcpClient {
  searchRestaurants(input: z.input<typeof SearchRestaurantsInputSchema>): Promise<z.output<typeof SearchRestaurantsOutputSchema>>;
  getMenu(input: z.input<typeof GetMenuInputSchema>): Promise<z.output<typeof GetMenuOutputSchema>>;
  buildCart(input: z.input<typeof BuildCartInputSchema>): Promise<z.output<typeof BuildCartOutputSchema>>;
  estimateFees(input: z.input<typeof EstimateFeesInputSchema>): Promise<z.output<typeof EstimateFeesOutputSchema>>;
  placeOrder(input: z.input<typeof PlaceOrderInputSchema>): Promise<z.output<typeof PlaceOrderOutputSchema>>;
  getOrderStatus(input: z.input<typeof GetOrderStatusInputSchema>): Promise<z.output<typeof GetOrderStatusOutputSchema>>;
  cancelOrder(input: z.input<typeof CancelOrderInputSchema>): Promise<z.output<typeof CancelOrderOutputSchema>>;
  getServiceability(input: z.input<typeof ServiceabilityInputSchema>): Promise<z.output<typeof ServiceabilityOutputSchema>>;
}

export type ToolName = keyof SwiggyMcpClient;
export type ToolSchemas = {
  [K in ToolName]: { input: z.ZodType; output: z.ZodType };
};

export const toolSchemas: ToolSchemas = {
  searchRestaurants: { input: SearchRestaurantsInputSchema, output: SearchRestaurantsOutputSchema },
  getMenu: { input: GetMenuInputSchema, output: GetMenuOutputSchema },
  buildCart: { input: BuildCartInputSchema, output: BuildCartOutputSchema },
  estimateFees: { input: EstimateFeesInputSchema, output: EstimateFeesOutputSchema },
  placeOrder: { input: PlaceOrderInputSchema, output: PlaceOrderOutputSchema },
  getOrderStatus: { input: GetOrderStatusInputSchema, output: GetOrderStatusOutputSchema },
  cancelOrder: { input: CancelOrderInputSchema, output: CancelOrderOutputSchema },
  getServiceability: { input: ServiceabilityInputSchema, output: ServiceabilityOutputSchema },
};
