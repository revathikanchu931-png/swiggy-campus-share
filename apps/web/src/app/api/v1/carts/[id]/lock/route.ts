import { prisma } from "@campus-share/db";
import { api, ApiError } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { persistCartTransition } from "@/lib/cart-service";
import { cartResponse } from "@/lib/cart-view";
import { publishCartEvent } from "@/lib/events";
import { getMcpClient } from "@/lib/mcp";

export const POST = api<{ params: { id: string } }>(async (request, { params }) => {
  const user = await requireUser(request);
  const preview = await prisma.sharedCart.findUnique({ where: { id: params.id }, include: { items: true, hostel: { select: { campusId: true } } } });
  if (!preview) throw new ApiError(404, "CART_NOT_FOUND", "This shared cart no longer exists");
  if (preview.hostUserId !== user.id || preview.hostel.campusId !== user.campusId) throw new ApiError(403, "HOST_ONLY", "Only the cart host can close this cart");
  const previewItems = new Map<string, number>();
  for (const item of preview.items) previewItems.set(item.menuItemId, (previewItems.get(item.menuItemId) ?? 0) + item.qty);
  const built = await getMcpClient().buildCart({ restaurantId: preview.restaurantId, items: [...previewItems].map(([itemId, qty]) => ({ itemId, qty })) });
  if (built.unavailableItemIds.length > 0) throw new ApiError(409, "OUT_OF_STOCK", "One or more cart items are out of stock; update the cart before closing it", { itemIds: built.unavailableItemIds, reconfirmRequired: true });
  const event = await prisma.$transaction(async (tx) => {
    const cart = await tx.sharedCart.findUnique({ where: { id: params.id }, include: { items: { include: { menuItem: { select: { pricePaise: true } } } }, participants: true, hostel: { select: { campusId: true } } } });
    if (!cart) throw new ApiError(404, "CART_NOT_FOUND", "This shared cart no longer exists");
    if (cart.hostUserId !== user.id || cart.hostel.campusId !== user.campusId) throw new ApiError(403, "HOST_ONLY", "Only the cart host can close this cart");
    if (cart.version !== preview.version) throw new ApiError(409, "STALE_VERSION", "Cart changed while stock was checked; retry to confirm the latest cart");
    const subtotalPaise = cart.items.reduce((sum, item) => sum + item.menuItem.pricePaise * item.qty, 0);
    if (subtotalPaise !== built.subtotalPaise) throw new ApiError(409, "PRICE_CHANGED", "The restaurant menu price changed; review the new total before closing", { localSubtotalPaise: subtotalPaise, restaurantSubtotalPaise: built.subtotalPaise, reconfirmRequired: true });
    const fulfilled = cart.participants.length >= cart.minParticipants && subtotalPaise >= cart.minSubtotalPaise;
    const next = fulfilled ? "LOCKED" : "EXPIRED_UNDERFILLED";
    const transition = await persistCartTransition(tx, cart, next, { now: Date.now(), actorId: user.id, participantCount: cart.participants.length, subtotalPaise });
    return transition;
  });
  publishCartEvent(event);
  return cartResponse(params.id);
});

