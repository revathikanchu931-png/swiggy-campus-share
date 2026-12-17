import { z } from "zod";
import { prisma } from "@campus-share/db";
import { api, ApiError, rateLimit } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { cartResponse } from "@/lib/cart-view";
import { publishCartEvent } from "@/lib/events";

const Params = z.object({ id: z.string().min(1) });

export const POST = api<{ params: { id: string } }>(async (request, { params }) => {
  const user = await requireUser(request);
  rateLimit(`cart-join:${user.id}`, 20, 60_000);
  const { id } = Params.parse(params);
  const event = await prisma.$transaction(async (tx) => {
    const cart = await tx.sharedCart.findUnique({ where: { id }, include: { hostel: { select: { campusId: true } } } });
    if (!cart) throw new ApiError(404, "CART_NOT_FOUND", "This shared cart no longer exists");
    if (cart.hostelId !== user.hostelId || cart.hostel.campusId !== user.campusId) throw new ApiError(403, "CART_ACCESS_DENIED", "This cart belongs to a different hostel");
    if (cart.status !== "OPEN" || !cart.closesAt || cart.closesAt.getTime() <= Date.now()) throw new ApiError(409, "CART_NOT_OPEN", "This cart is no longer accepting participants");
    const existing = await tx.cartParticipant.findUnique({ where: { cartId_userId: { cartId: id, userId: user.id } } });
    if (existing) return { type: "cart.participant", cartId: id, status: cart.status, version: cart.version, at: Date.now(), data: { userId: user.id, joined: true } };
    await tx.cartParticipant.create({ data: { cartId: id, userId: user.id } });
    const update = await tx.sharedCart.updateMany({ where: { id, version: cart.version, status: "OPEN" }, data: { version: { increment: 1 } } });
    if (update.count !== 1) throw new ApiError(409, "STALE_VERSION", "Cart changed before you joined; retry to see its latest state");
    await tx.auditLog.create({ data: { userId: user.id, entityType: "SharedCart", entityId: id, action: "CART_PARTICIPANT_JOINED", details: { version: cart.version + 1 } } });
    return { type: "cart.participant", cartId: id, status: cart.status, version: cart.version + 1, at: Date.now(), data: { userId: user.id, joined: true } };
  });
  publishCartEvent(event);
  return cartResponse(id);
});

