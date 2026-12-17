import { z } from "zod";
import { prisma } from "@campus-share/db";
import { api, ApiError, readJson, rateLimit } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { cartResponse } from "@/lib/cart-view";
import { publishCartEvent } from "@/lib/events";
import { getMcpClient } from "@/lib/mcp";
import { CartItemSchema } from "@/lib/api-contracts";

const Params = z.object({ id: z.string().min(1) });

export const POST = api<{ params: { id: string } }>(async (request, { params }) => {
  const user = await requireUser(request);
  rateLimit(`cart-items:${user.id}`, 60, 60_000);
  const { id } = Params.parse(params);
  const input = await readJson(request, CartItemSchema);
  const cart = await prisma.sharedCart.findUnique({ where: { id }, include: { hostel: { select: { campusId: true } }, participants: { where: { userId: user.id }, select: { id: true } } } });
  if (!cart) throw new ApiError(404, "CART_NOT_FOUND", "This shared cart no longer exists");
  if (cart.hostelId !== user.hostelId || cart.hostel.campusId !== user.campusId) throw new ApiError(403, "CART_ACCESS_DENIED", "This cart belongs to a different hostel");
  if (cart.status !== "OPEN" || !cart.closesAt || cart.closesAt.getTime() <= Date.now()) throw new ApiError(409, "CART_NOT_OPEN", "Items can only change while the cart is open");
  if (cart.participants.length === 0) throw new ApiError(403, "CART_MEMBERSHIP_REQUIRED", "Join this cart before adding items");
  const menuItem = await prisma.menuItem.findFirst({ where: { id: input.menuItemId, restaurantId: cart.restaurantId, available: true } });
  if (!menuItem) throw new ApiError(404, "MENU_ITEM_UNAVAILABLE", "That item is not available in this restaurant's menu");
  const lines = await prisma.cartItem.findMany({ where: { cartId: id }, select: { menuItemId: true, userId: true, qty: true, notes: true } });
  const proposed = new Map<string, number>();
  for (const line of lines) proposed.set(line.menuItemId, (proposed.get(line.menuItemId) ?? 0) + line.qty);
  const existingMatchingLine = lines.find((line) => line.menuItemId === menuItem.id && line.userId === user.id && line.notes === input.notes);
  proposed.set(menuItem.id, (proposed.get(menuItem.id) ?? 0) - (existingMatchingLine?.qty ?? 0) + input.qty);
  const built = await getMcpClient().buildCart({ restaurantId: cart.restaurantId, items: [...proposed].map(([itemId, qty]) => ({ itemId, qty })) });
  if (built.unavailableItemIds.length > 0) throw new ApiError(409, "OUT_OF_STOCK", "One or more cart items are out of stock", { itemIds: built.unavailableItemIds, reconfirmRequired: true });
  if (built.priceChanged) throw new ApiError(409, "PRICE_CHANGED", "The menu price changed; review the updated cart before continuing", { reconfirmRequired: true });
  const event = await prisma.$transaction(async (tx) => {
    await tx.cartItem.upsert({ where: { cartId_userId_menuItemId_notes: { cartId: id, userId: user.id, menuItemId: menuItem.id, notes: input.notes } }, create: { cartId: id, userId: user.id, menuItemId: menuItem.id, qty: input.qty, notes: input.notes }, update: { qty: input.qty } });
    const update = await tx.sharedCart.updateMany({ where: { id, version: cart.version, status: "OPEN" }, data: { version: { increment: 1 } } });
    if (update.count !== 1) throw new ApiError(409, "STALE_VERSION", "Cart changed before your item was saved; retry");
    await tx.auditLog.create({ data: { userId: user.id, entityType: "SharedCart", entityId: id, action: "CART_ITEM_UPDATED", details: { menuItemId: menuItem.id, qty: input.qty, version: cart.version + 1 } } });
    return { type: "cart.item", cartId: id, status: cart.status, version: cart.version + 1, at: Date.now() };
  });
  publishCartEvent(event);
  return cartResponse(id);
});

