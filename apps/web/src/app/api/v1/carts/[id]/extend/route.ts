import { prisma } from "@campus-share/db";
import { api, ApiError, readJson } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { persistCartExtension } from "@/lib/cart-service";
import { cartResponse } from "@/lib/cart-view";
import { publishCartEvent } from "@/lib/events";
import { CartExtensionSchema } from "@/lib/api-contracts";

export const POST = api<{ params: { id: string } }>(async (request, { params }) => {
  const user = await requireUser(request);
  const body = await readJson(request, CartExtensionSchema);
  const event = await prisma.$transaction(async (tx) => {
    const cart = await tx.sharedCart.findUnique({ where: { id: params.id }, include: { items: { include: { menuItem: { select: { pricePaise: true } } } }, participants: true, hostel: { select: { campusId: true } } } });
    if (!cart) throw new ApiError(404, "CART_NOT_FOUND", "This shared cart no longer exists");
    if (cart.hostel.campusId !== user.campusId || cart.hostelId !== user.hostelId) throw new ApiError(403, "CART_ACCESS_DENIED", "This cart belongs to a different hostel");
    const subtotalPaise = cart.items.reduce((sum, item) => sum + item.menuItem.pricePaise * item.qty, 0);
    return persistCartExtension(tx, cart, user.id, Date.now(), body.minutes, cart.participants.length, subtotalPaise);
  });
  publishCartEvent(event);
  return cartResponse(params.id);
});

