import { DEFAULT_CONFIG } from "@campus-share/core";
import { prisma } from "@campus-share/db";
import { api, ApiError, readJson, rateLimit } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { cartResponse, DEFAULT_FEE_SCHEDULE, FeeScheduleSchema } from "@/lib/cart-view";
import { persistCartTransition } from "@/lib/cart-service";
import { publishCartEvent } from "@/lib/events";
import { getMcpClient } from "@/lib/mcp";
import { readOpsNumber, readOpsText } from "@/lib/ops-config";
import { CreateCartSchema } from "@/lib/api-contracts";

export const GET = api(async (request) => {
  const user = await requireUser(request);
  if (!user.hostelId) throw new ApiError(409, "ONBOARDING_REQUIRED", "Choose your hostel before browsing shared carts");
  const carts = await prisma.sharedCart.findMany({ where: { hostelId: user.hostelId, status: { in: ["OPEN", "LOCKED", "PREPARING", "PICKED_UP"] } }, orderBy: { closesAt: "asc" }, take: 50, select: { id: true, status: true, closesAt: true, restaurant: { select: { name: true } }, participants: { select: { userId: true } }, minParticipants: true } });
  return carts.map((cart) => ({ ...cart, closesAt: cart.closesAt?.toISOString() ?? null, participants: cart.participants.length }));
});

export const POST = api(async (request) => {
  const user = await requireUser(request);
  if (!user.hostelId) throw new ApiError(409, "ONBOARDING_REQUIRED", "Choose your hostel before opening a cart");
  rateLimit(`cart-create:${user.id}`, 5, 60_000);
  const input = await readJson(request, CreateCartSchema);
  const idempotencyKey = request.headers.get("idempotency-key");
  if (!idempotencyKey || idempotencyKey.length > 128) throw new ApiError(400, "IDEMPOTENCY_KEY_REQUIRED", "Send an Idempotency-Key header to open this cart safely");
  const existing = await prisma.sharedCart.findUnique({ where: { idempotencyKey }, select: { id: true, hostUserId: true } });
  if (existing) {
    if (existing.hostUserId !== user.id) throw new ApiError(409, "IDEMPOTENCY_CONFLICT", "This idempotency key belongs to another cart");
    return cartResponse(existing.id);
  }
  const restaurant = await prisma.restaurant.findUnique({ where: { id: input.restaurantId } });
  if (!restaurant) throw new ApiError(404, "RESTAURANT_NOT_FOUND", "Restaurant is not available");
  const hostel = await prisma.hostel.findFirst({ where: { id: user.hostelId, campusId: user.campusId } });
  if (!hostel) throw new ApiError(403, "HOSTEL_ACCESS_DENIED", "Your hostel is outside this campus");
  const serviceability = await getMcpClient().getServiceability({ campusId: user.campusId, restaurantId: restaurant.id, lat: hostel.dropPointLat, lng: hostel.dropPointLng });
  if (!serviceability.serviceable) throw new ApiError(422, "NOT_SERVICEABLE", serviceability.reason ?? "Restaurant does not deliver to this campus");
  const configuredWindow = await readOpsNumber("CART_WINDOW_MINUTES", DEFAULT_CONFIG.cartWindowMinutes);
  const strategy = await readOpsText("FEE_SPLIT_STRATEGY", DEFAULT_FEE_SCHEDULE.strategy);
  const restaurantSchedule = FeeScheduleSchema.safeParse(restaurant.feeSchedule);
  const baseSchedule = restaurantSchedule.success ? restaurantSchedule.data : DEFAULT_FEE_SCHEDULE;
  const feeSchedule = { ...baseSchedule, strategy: strategy === "EQUAL" || strategy === "HYBRID" || strategy === "PROPORTIONAL_TO_SUBTOTAL" ? strategy : DEFAULT_FEE_SCHEDULE.strategy };
  const now = Date.now();
  const result = await prisma.$transaction(async (tx) => {
    const cart = await tx.sharedCart.create({ data: { hostelId: hostel.id, restaurantId: restaurant.id, hostUserId: user.id, status: "DRAFT", dropPoint: { label: hostel.dropPointLabel, lat: hostel.dropPointLat, lng: hostel.dropPointLng }, minParticipants: input.minParticipants, minSubtotalPaise: Math.max(1, restaurant.minimumPaise, input.minSubtotalPaise ?? 0), feeSnapshot: { ...feeSchedule, packagingByCategoryPaise: { ...feeSchedule.packagingByCategoryPaise } }, idempotencyKey } });
    await tx.cartParticipant.create({ data: { cartId: cart.id, userId: user.id } });
    const event = await persistCartTransition(tx, cart, "OPEN", { now, actorId: user.id, cartWindowMinutes: configuredWindow });
    return { id: cart.id, event };
  });
  publishCartEvent(result.event);
  return cartResponse(result.id);
});

