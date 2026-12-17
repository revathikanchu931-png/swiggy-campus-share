import { McpError } from "@campus-share/mcp";
import { prisma, type Prisma } from "@campus-share/db";
import { api, ApiError, readJson, rateLimit } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { persistCartTransition } from "@/lib/cart-service";
import { cartResponse } from "@/lib/cart-view";
import { publishCartEvent } from "@/lib/events";
import { getMcpClient } from "@/lib/mcp";
import { assignEligibleCartsToBatches } from "@/lib/batching-service";
import { CartPaymentSchema } from "@/lib/api-contracts";

async function refundRedemption(tx: Prisma.TransactionClient, cartId: string, participant: { userId: string }): Promise<void> {
  const debitKey = `redemption:${cartId}:${participant.userId}`;
  const debit = await tx.rewardLedger.findUnique({ where: { idempotencyKey: debitKey } });
  if (!debit || debit.points >= 0) return;
  const refundKey = `redemption-refund:${cartId}:${participant.userId}`;
  if (await tx.rewardLedger.findUnique({ where: { idempotencyKey: refundKey }, select: { id: true } })) return;
  await tx.rewardLedger.create({ data: { userId: participant.userId, type: "REDEMPTION_REFUND", points: Math.abs(debit.points), reason: "Refunded reward redemption after cart cancellation", refId: cartId, idempotencyKey: refundKey } });
}

export const POST = api<{ params: { id: string } }>(async (request, { params }) => {
  const user = await requireUser(request);
  rateLimit(`cart-payment:${user.id}`, 20, 60_000);
  const idempotencyKey = request.headers.get("idempotency-key");
  if (!idempotencyKey || idempotencyKey.length > 128) throw new ApiError(400, "IDEMPOTENCY_KEY_REQUIRED", "Send an Idempotency-Key header to confirm this payment safely");
  const body = await readJson(request, CartPaymentSchema);
  const paymentRef = `pay:${params.id}:${user.id}:${idempotencyKey}`;
  const feeView = await cartResponse(params.id);
  const outcome = await prisma.$transaction(async (tx) => {
    const cart = await tx.sharedCart.findUnique({ where: { id: params.id }, include: { hostel: { select: { campusId: true } }, participants: true, items: { include: { menuItem: { select: { pricePaise: true } } } } } });
    if (!cart) throw new ApiError(404, "CART_NOT_FOUND", "This shared cart no longer exists");
    if (cart.hostelId !== user.hostelId || cart.hostel.campusId !== user.campusId) throw new ApiError(403, "CART_ACCESS_DENIED", "This cart belongs to a different hostel");
    if (cart.status === "PLACED") return { event: null, allPaid: true, failed: false };
    if (cart.status !== "LOCKED") throw new ApiError(409, "PAYMENT_NOT_AVAILABLE", "This cart is not ready for payment");
    const participant = cart.participants.find((entry) => entry.userId === user.id);
    if (!participant || participant.paymentStatus === "FAILED" || participant.paymentStatus === "REFUNDED") throw new ApiError(403, "CART_PARTICIPANT_REQUIRED", "You are not an active participant in this cart");
    if (participant.paymentStatus === "PAID") {
      if (participant.paymentRef !== paymentRef) throw new ApiError(409, "PAYMENT_ALREADY_COMPLETED", "This participant has already paid with a different idempotency key");
      const activeParticipants = cart.participants.filter((entry) => entry.paymentStatus !== "FAILED" && entry.paymentStatus !== "REFUNDED");
      return { event: null, allPaid: activeParticipants.every((entry) => entry.paymentStatus === "PAID"), failed: false };
    }
    if (cart.version !== feeView.version) throw new ApiError(409, "STALE_VERSION", "Cart fees changed; refresh before confirming payment");
    if (cart.paymentDeadline && cart.paymentDeadline.getTime() <= Date.now()) throw new ApiError(409, "PAYMENT_WINDOW_EXPIRED", "The three-minute payment window has expired");
    const now = Date.now();
    if (body.simulateFailure) {
      await tx.cartParticipant.update({ where: { id: participant.id }, data: { paymentStatus: "FAILED", paymentRef } });
      await tx.cartItem.deleteMany({ where: { cartId: cart.id, userId: user.id } });
      await tx.auditLog.create({ data: { userId: user.id, entityType: "SharedCart", entityId: cart.id, action: "MOCK_PAYMENT_FAILED", details: { paymentRef } } });
      const active = cart.participants.filter((entry) => entry.userId !== user.id && entry.paymentStatus !== "FAILED" && entry.paymentStatus !== "REFUNDED");
      const remainingItems = cart.items.filter((item) => item.userId !== user.id);
      const subtotalPaise = remainingItems.reduce((sum, item) => sum + item.menuItem.pricePaise * item.qty, 0);
      const stillMeetsMinimum = active.length >= cart.minParticipants && subtotalPaise >= cart.minSubtotalPaise;
      if (!stillMeetsMinimum) {
        const paidParticipants = cart.participants.filter((entry) => entry.paymentStatus === "PAID");
        for (const paid of paidParticipants) await refundRedemption(tx, cart.id, paid);
        await tx.cartParticipant.updateMany({ where: { cartId: cart.id, paymentStatus: "PAID" }, data: { paymentStatus: "REFUNDED", paidPaise: 0 } });
        const event = await persistCartTransition(tx, cart, "CANCELLED", { now, actorId: user.id });
        return { event, allPaid: false, failed: true };
      }
      const update = await tx.sharedCart.updateMany({ where: { id: cart.id, version: cart.version, status: "LOCKED" }, data: { version: { increment: 1 } } });
      if (update.count !== 1) throw new ApiError(409, "STALE_VERSION", "Cart changed before this payment failure was applied");
      return { event: { type: "cart.payment", cartId: cart.id, status: "LOCKED", version: cart.version + 1, at: now, data: { userId: user.id, paymentStatus: "FAILED", stillMeetsMinimum } }, allPaid: false, failed: true };
    }
    const share = feeView.fees.participants.find((entry) => entry.participantId === user.id);
    if (!share) throw new ApiError(409, "FEE_SPLIT_MISSING", "Your cart share could not be calculated");
    const pointsToPaise = feeView.feeSchedule.pointsToPaise;
    const pointsSpent = pointsToPaise > 0 ? share.rewardPaise / pointsToPaise : 0;
    if (!Number.isInteger(pointsSpent)) throw new ApiError(500, "REWARD_CALCULATION_ERROR", "Reward redemption is not a whole point amount");
    if (pointsSpent > 0) {
      const existingDebit = await tx.rewardLedger.findUnique({ where: { idempotencyKey: `redemption:${cart.id}:${user.id}` }, select: { points: true } });
      if (!existingDebit) {
        const balance = await tx.rewardLedger.aggregate({ where: { userId: user.id }, _sum: { points: true } });
        if ((balance._sum.points ?? 0) < pointsSpent) throw new ApiError(409, "INSUFFICIENT_REWARD_POINTS", "Your available reward balance changed; adjust redemption and retry");
        await tx.rewardLedger.create({ data: { userId: user.id, type: "REDEMPTION", points: -pointsSpent, reason: "Applied points to shared-cart payment", refId: cart.id, idempotencyKey: `redemption:${cart.id}:${user.id}` } });
      }
    }
    await tx.cartParticipant.update({ where: { id: participant.id }, data: { paymentStatus: "PAID", paymentRef, paidPaise: share.totalPaise } });
    const update = await tx.sharedCart.updateMany({ where: { id: cart.id, version: cart.version, status: "LOCKED" }, data: { version: { increment: 1 } } });
    if (update.count !== 1) throw new ApiError(409, "STALE_VERSION", "Cart changed before payment was recorded; retry with the same idempotency key");
    await tx.auditLog.create({ data: { userId: user.id, entityType: "SharedCart", entityId: cart.id, action: "MOCK_PAYMENT_SUCCEEDED", details: { paymentRef, paidPaise: share.totalPaise, version: cart.version + 1 } } });
    const active = cart.participants.filter((entry) => entry.paymentStatus !== "FAILED" && entry.paymentStatus !== "REFUNDED");
    const allPaid = active.every((entry) => entry.userId === user.id || entry.paymentStatus === "PAID");
    return { event: { type: "cart.payment", cartId: cart.id, status: "LOCKED", version: cart.version + 1, at: now, data: { userId: user.id, paymentStatus: "PAID", paidPaise: share.totalPaise } }, allPaid, failed: false };
  });
  if (outcome.event) publishCartEvent(outcome.event);
  if (outcome.failed || !outcome.allPaid) return { cart: await cartResponse(params.id), order: null };
  const current = await cartResponse(params.id);
  if (current.order) return { cart: current, order: current.order };
  if (!current.batch) await assignEligibleCartsToBatches(params.id);
  const activeParticipants = current.participants.filter((participant) => participant.paymentStatus === "PAID");
  const totalPaise = activeParticipants.reduce((sum, participant) => sum + participant.paidPaise, 0);
  const client = getMcpClient();
  let placed: Awaited<ReturnType<typeof client.placeOrder>>;
  try {
    placed = await client.placeOrder({ cartId: params.id, restaurantId: current.restaurant.id, totalPaise, idempotencyKey: `order:${params.id}` });
  } catch (error) {
    if (!(error instanceof McpError) || !["OUT_OF_STOCK", "PRICE_CHANGED", "RESTAURANT_CLOSED"].includes(error.code)) throw error;
    const cancelEvent = await prisma.$transaction(async (tx) => {
      const cart = await tx.sharedCart.findUnique({ where: { id: params.id }, include: { participants: true } });
      if (!cart || cart.status !== "LOCKED") return null;
      for (const participant of cart.participants.filter((entry) => entry.paymentStatus === "PAID")) await refundRedemption(tx, cart.id, participant);
      await tx.cartParticipant.updateMany({ where: { cartId: cart.id, paymentStatus: "PAID" }, data: { paymentStatus: "REFUNDED", paidPaise: 0 } });
      return persistCartTransition(tx, cart, "CANCELLED", { now: Date.now(), actorId: user.id });
    });
    if (cancelEvent) publishCartEvent(cancelEvent);
    throw new ApiError(409, error.code, `${error.message}. Participants were refunded; review the menu and start another cart.`, { reconfirmRequired: true });
  }
  const placement = await prisma.$transaction(async (tx) => {
    const cart = await tx.sharedCart.findUnique({ where: { id: params.id }, include: { participants: true } });
    if (!cart) throw new ApiError(404, "CART_NOT_FOUND", "This shared cart no longer exists");
    const existing = await tx.order.findUnique({ where: { cartId: cart.id } });
    if (existing) return { event: null, order: existing };
    if (cart.status !== "LOCKED" || cart.participants.some((participant) => participant.paymentStatus !== "PAID" && participant.paymentStatus !== "FAILED" && participant.paymentStatus !== "REFUNDED")) throw new ApiError(409, "PAYMENTS_PENDING", "Every active participant must pay before order placement");
    const event = await persistCartTransition(tx, cart, "PLACED", { now: Date.now(), actorId: user.id, allPaymentsSettled: true });
    const order = await tx.order.create({ data: { cartId: cart.id, restaurantId: cart.restaurantId, batchId: cart.batchId, mockSwiggyRef: placed.orderRef, status: placed.status, totalPaise, idempotencyKey: `order:${cart.id}`, timeline: [{ status: "PLACED", at: placed.placedAt }] } });
    return { event, order };
  });
  if (placement.event) publishCartEvent(placement.event);
  return { cart: await cartResponse(params.id), order: placement.order };
});

