import { z } from "zod";

export const RestaurantSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  cuisines: z.array(z.string()),
  rating: z.number().min(0).max(5),
  etaMinutes: z.number().int().positive(),
  minimumPaise: z.number().int().nonnegative(),
  serviceable: z.boolean(),
});

export const MenuItemSchema = z.object({
  id: z.string().min(1),
  restaurantId: z.string().min(1),
  name: z.string().min(1),
  pricePaise: z.number().int().nonnegative(),
  prepMinutes: z.number().int().nonnegative(),
  category: z.string(),
  veg: z.boolean(),
  weightGrams: z.number().int().nonnegative(),
  available: z.boolean(),
});

export const SearchRestaurantsInputSchema = z.object({
  campusId: z.string().min(1),
  query: z.string().default(""),
  vegOnly: z.boolean().default(false),
  cuisine: z.string().optional(),
});
export const SearchRestaurantsOutputSchema = z.array(RestaurantSchema);
export const GetMenuInputSchema = z.object({ restaurantId: z.string().min(1) });
export const GetMenuOutputSchema = z.array(MenuItemSchema);
export const BuildCartInputSchema = z.object({ restaurantId: z.string().min(1), items: z.array(z.object({ itemId: z.string(), qty: z.number().int().positive() })).min(1) });
export const BuildCartOutputSchema = z.object({ subtotalPaise: z.number().int().nonnegative(), itemCount: z.number().int().nonnegative(), unavailableItemIds: z.array(z.string()), priceChanged: z.boolean() });
export const EstimateFeesInputSchema = z.object({ subtotalPaise: z.number().int().nonnegative(), participantCount: z.number().int().positive(), distanceKm: z.number().nonnegative() });
export const EstimateFeesOutputSchema = z.object({ deliveryPaise: z.number().int().nonnegative(), platformPaise: z.number().int().nonnegative(), packagingPaise: z.number().int().nonnegative(), taxPaise: z.number().int().nonnegative(), totalPaise: z.number().int().nonnegative() });
export const PlaceOrderInputSchema = z.object({ cartId: z.string().min(1), restaurantId: z.string().min(1), totalPaise: z.number().int().nonnegative(), idempotencyKey: z.string().min(1) });
export const PlaceOrderOutputSchema = z.object({ orderRef: z.string(), status: z.string(), placedAt: z.string().datetime() });
export const GetOrderStatusInputSchema = z.object({ orderRef: z.string().min(1) });
export const GetOrderStatusOutputSchema = z.object({ orderRef: z.string(), status: z.enum(["PLACED", "PREPARING", "PICKED_UP", "DELIVERED", "CANCELLED"]), updatedAt: z.string().datetime() });
export const CancelOrderInputSchema = z.object({ orderRef: z.string().min(1), reason: z.string().min(1) });
export const CancelOrderOutputSchema = z.object({ cancelled: z.boolean(), refundPaise: z.number().int().nonnegative() });
export const ServiceabilityInputSchema = z.object({ campusId: z.string(), restaurantId: z.string(), lat: z.number(), lng: z.number() });
export const ServiceabilityOutputSchema = z.object({ serviceable: z.boolean(), etaMinutes: z.number().int().nonnegative(), reason: z.string().optional() });

export type SearchRestaurantsInput = z.infer<typeof SearchRestaurantsInputSchema>;
export type Restaurant = z.infer<typeof RestaurantSchema>;
export type MenuItem = z.infer<typeof MenuItemSchema>;
export type BuildCartInput = z.infer<typeof BuildCartInputSchema>;
export type FeeInput = z.infer<typeof EstimateFeesInputSchema>;
export type PlaceOrderInput = z.infer<typeof PlaceOrderInputSchema>;
export type OrderStatus = z.infer<typeof GetOrderStatusOutputSchema>;
