import { prisma } from "@campus-share/db";
import { api, ApiError, readJson } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { cartResponse } from "@/lib/cart-view";
import { publishCartEvent } from "@/lib/events";
import { CartRewardsSchema } from "@/lib/api-contracts";

export const POST = api<{ params: { id: string } }>(async (request, { params }) => {
  const user = await requireUser(request);
  const idempotencyKey = request.headers.get("idempotency-key");
  if (!idempotencyKey || idempotencyKey.length > 128) throw new ApiError(400, "IDEMPOTENCY_KEY_REQUIRED", "Send an Idempotency-Key header to update your cart redemption safely");
  const body = await readJson(request, CartRewardsSchema);
  const event = await prisma.$transaction(async (tx) => {
    const cart = await tx.sharedCart.findUnique({ where: { id: params.id }, include: { hostel: { select: { campusId: true } } } });
    if (!cart) throw new ApiError(404, "CART_NOT_FOUND", "This shared cart no longer exists");
    if (cart.hostelId !== user.hostelId || cart.hostel.campusId !== user.campusId) throw new ApiError(403, "CART_ACCESS_DENIED", "This cart belongs to a different hostel");
    if (cart.status !== "OPEN" && cart.status !== "LOCKED") throw new ApiError(409, "CART_NOT_REDEEMABLE", "Rewards can only be applied before an order is placed");
    if (cart.status === "OPEN" && (!cart.closesAt || cart.closesAt.getTime() <= Date.now())) throw new ApiError(409, "CART_NOT_OPEN", "This cart is no longer accepting changes");
    const participant = await tx.cartParticipant.findUnique({ where: { cartId_userId: { cartId: cart.id, userId: user.id } } });
    if (!participant || participant.paymentStatus !== "PENDING") throw new ApiError(403, "CART_PARTICIPANT_REQUIRED", "Join the cart before applying rewards");
    const balance = await tx.rewardLedger.aggregate({ where: { userId: user.id }, _sum: { points: true } });
    if (body.points > (balance._sum.points ?? 0)) throw new ApiError(409, "INSUFFICIENT_REWARD_POINTS", "You do not have enough points for this redemption");
    const updatedParticipant = await tx.cartParticipant.update({ where: { id: participant.id }, data: { rewardPointsRequested: body.points } });
    const updatedCart = await tx.sharedCart.updateMany({ where: { id: cart.id, version: cart.version, status: cart.status }, data: { version: { increment: 1 } } });
    if (updatedCart.count !== 1) throw new ApiError(409, "STALE_VERSION", "Cart changed before your reward choice was saved; retry");
    await tx.auditLog.create({ data: { userId: user.id, entityType: "SharedCart", entityId: cart.id, action: "REWARD_REDEMPTION_SELECTED", details: { points: updatedParticipant.rewardPointsRequested, idempotencyKey, version: cart.version + 1 } } });
    return { type: "cart.fees", cartId: cart.id, status: cart.status, version: cart.version + 1, at: Date.now() };
  });
  publishCartEvent(event);
  return cartResponse(params.id);
});

