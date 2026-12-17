import { z } from "zod";
import { prisma } from "@campus-share/db";
import { api, ApiError } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { cartResponse } from "@/lib/cart-view";
import { publishCartEvent } from "@/lib/events";

export const DELETE = api<{ params: { id: string; itemId: string } }>(async (request, { params }) => {
  const user = await requireUser(request);
  const values = z.object({ id: z.string().min(1), itemId: z.string().min(1) }).parse(params);
  const event = await prisma.$transaction(async (tx) => {
    const cart = await tx.sharedCart.findUnique({ where: { id: values.id }, include: { hostel: { select: { campusId: true } } } });
    if (!cart) throw new ApiError(404, "CART_NOT_FOUND", "This shared cart no longer exists");
    if (cart.hostelId !== user.hostelId || cart.hostel.campusId !== user.campusId) throw new ApiError(403, "CART_ACCESS_DENIED", "This cart belongs to a different hostel");
    if (cart.status !== "OPEN" || !cart.closesAt || cart.closesAt.getTime() <= Date.now()) throw new ApiError(409, "CART_NOT_OPEN", "Items can only change while the cart is open");
    const removed = await tx.cartItem.deleteMany({ where: { id: values.itemId, cartId: values.id, userId: user.id } });
    if (removed.count !== 1) throw new ApiError(404, "ITEM_NOT_FOUND", "You can remove only your own cart items");
    const update = await tx.sharedCart.updateMany({ where: { id: values.id, version: cart.version, status: "OPEN" }, data: { version: { increment: 1 } } });
    if (update.count !== 1) throw new ApiError(409, "STALE_VERSION", "Cart changed before your item was removed; retry");
    await tx.auditLog.create({ data: { userId: user.id, entityType: "SharedCart", entityId: values.id, action: "CART_ITEM_REMOVED", details: { itemId: values.itemId, version: cart.version + 1 } } });
    return { type: "cart.item", cartId: values.id, status: cart.status, version: cart.version + 1, at: Date.now() };
  });
  publishCartEvent(event);
  return cartResponse(values.id);
});

