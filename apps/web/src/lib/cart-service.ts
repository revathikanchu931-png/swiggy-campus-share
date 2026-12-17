import type { Prisma, SharedCart } from "@campus-share/db";
import { extendCart, transitionCart, type CartContext, type CartState, type CartStatus } from "@campus-share/core";
import { ApiError } from "./api.js";

export const asCartState = (cart: SharedCart): CartState => ({
  id: cart.id,
  status: cart.status as CartStatus,
  version: cart.version,
  opensAt: cart.opensAt?.getTime() ?? null,
  closesAt: cart.closesAt?.getTime() ?? null,
  extendedAt: cart.extendedAt?.getTime() ?? null,
  lockedAt: cart.lockedAt?.getTime() ?? null,
  paymentDeadline: cart.paymentDeadline?.getTime() ?? null,
  minParticipants: cart.minParticipants,
  minSubtotalPaise: cart.minSubtotalPaise,
});

export async function persistCartTransition(tx: Prisma.TransactionClient, cart: SharedCart, next: CartStatus, context: CartContext) {
  const outcome = transitionCart(asCartState(cart), next, { ...context, expectedVersion: cart.version });
  const updated = await tx.sharedCart.updateMany({
    where: { id: cart.id, version: cart.version, status: cart.status },
    data: {
      status: outcome.cart.status,
      version: outcome.cart.version,
      ...(outcome.cart.opensAt !== null ? { opensAt: new Date(outcome.cart.opensAt) } : {}),
      ...(outcome.cart.closesAt !== null ? { closesAt: new Date(outcome.cart.closesAt) } : {}),
      ...(outcome.cart.extendedAt !== null ? { extendedAt: new Date(outcome.cart.extendedAt) } : {}),
      ...(outcome.cart.lockedAt !== undefined && outcome.cart.lockedAt !== null ? { lockedAt: new Date(outcome.cart.lockedAt) } : {}),
      ...(outcome.cart.paymentDeadline !== undefined && outcome.cart.paymentDeadline !== null ? { paymentDeadline: new Date(outcome.cart.paymentDeadline) } : {}),
    },
  });
  if (updated.count !== 1) throw new ApiError(409, "STALE_VERSION", "Cart changed before this action could be applied");
  await tx.auditLog.create({ data: { userId: context.actorId === "system" ? null : context.actorId, entityType: "SharedCart", entityId: cart.id, action: "CART_TRANSITION", fromState: cart.status, toState: next, details: { version: outcome.cart.version, at: new Date(context.now).toISOString() } } });
  return outcome.event;
}

export async function persistCartExtension(tx: Prisma.TransactionClient, cart: SharedCart, actorId: string, now: number, minutes: number, participantCount: number, subtotalPaise: number) {
  const outcome = extendCart(asCartState(cart), cart.hostUserId === actorId, minutes, { now, actorId, participantCount, subtotalPaise });
  const updated = await tx.sharedCart.updateMany({ where: { id: cart.id, version: cart.version, status: cart.status }, data: { closesAt: new Date(outcome.cart.closesAt ?? now), extendedAt: new Date(now), version: outcome.cart.version } });
  if (updated.count !== 1) throw new ApiError(409, "STALE_VERSION", "Cart changed before this action could be applied");
  await tx.auditLog.create({ data: { userId: actorId, entityType: "SharedCart", entityId: cart.id, action: "CART_EXTENDED", fromState: cart.status, toState: cart.status, details: { minutes, newClosesAt: new Date(outcome.cart.closesAt ?? now).toISOString() } } });
  return outcome.event;
}

