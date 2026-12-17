import { DEFAULT_CONFIG } from "../config.js";

export type CartStatus = "DRAFT" | "OPEN" | "LOCKED" | "PLACED" | "PREPARING" | "PICKED_UP" | "DELIVERED" | "EXPIRED_UNDERFILLED" | "CANCELLED" | "FAILED_PAYMENT";

export interface CartState {
  id: string;
  status: CartStatus;
  version: number;
  opensAt: number | null;
  closesAt: number | null;
  extendedAt: number | null;
  lockedAt?: number | null;
  paymentDeadline?: number | null;
  minParticipants: number;
  minSubtotalPaise: number;
}

export interface CartContext {
  now: number;
  actorId: string;
  participantCount?: number;
  subtotalPaise?: number;
  allPaymentsSettled?: boolean;
  expectedVersion?: number;
  cartWindowMinutes?: number;
  paymentWindowMinutes?: number;
}

export interface CartTransition {
  cart: CartState;
  audit: { entityType: "SharedCart"; entityId: string; action: "CART_TRANSITION"; fromState: CartStatus; toState: CartStatus; actorId: string; at: number };
  event: { type: "cart.status"; cartId: string; status: CartStatus; version: number; at: number };
}

export class CartTransitionError extends Error {
  constructor(readonly code: "ILLEGAL_TRANSITION" | "STALE_VERSION" | "WINDOW_NOT_OPEN" | "WINDOW_NOT_CLOSED" | "THRESHOLD_NOT_MET" | "PAYMENTS_PENDING" | "EXTENSION_NOT_ALLOWED" | "INVALID_WINDOW_CONFIG", message: string) {
    super(message);
    this.name = "CartTransitionError";
  }
}

const allowed: Readonly<Record<CartStatus, readonly CartStatus[]>> = {
  DRAFT: ["OPEN", "CANCELLED"],
  OPEN: ["LOCKED", "EXPIRED_UNDERFILLED", "CANCELLED"],
  LOCKED: ["PLACED", "FAILED_PAYMENT", "CANCELLED"],
  PLACED: ["PREPARING", "FAILED_PAYMENT"],
  PREPARING: ["PICKED_UP", "FAILED_PAYMENT"],
  PICKED_UP: ["DELIVERED"],
  DELIVERED: [],
  EXPIRED_UNDERFILLED: [],
  CANCELLED: [],
  FAILED_PAYMENT: [],
};

export function transitionCart(current: CartState, next: CartStatus, context: CartContext): CartTransition {
  if (context.expectedVersion !== undefined && context.expectedVersion !== current.version) {
    throw new CartTransitionError("STALE_VERSION", "Cart changed before this action could be applied");
  }
  if (!allowed[current.status].includes(next)) {
    throw new CartTransitionError("ILLEGAL_TRANSITION", `Cannot move cart from ${current.status} to ${next}`);
  }
  if (current.status === "DRAFT" && next === "OPEN") {
    const windowMinutes = context.cartWindowMinutes ?? DEFAULT_CONFIG.cartWindowMinutes;
    if (!Number.isInteger(windowMinutes) || windowMinutes < DEFAULT_CONFIG.cartWindowMinMinutes || windowMinutes > DEFAULT_CONFIG.cartWindowMaxMinutes) {
      throw new CartTransitionError("INVALID_WINDOW_CONFIG", "Cart window must be between 10 and 20 minutes");
    }
    const opensAt = context.now;
    const updated: CartState = { ...current, status: next, opensAt, closesAt: opensAt + windowMinutes * 60_000, version: current.version + 1 };
    return result(current, updated, context);
  }
  if (current.status === "OPEN" && next === "LOCKED") {
    if (current.closesAt === null || context.now < current.closesAt) throw new CartTransitionError("WINDOW_NOT_CLOSED", "The cart is still accepting participants");
    if ((context.participantCount ?? 0) < current.minParticipants || (context.subtotalPaise ?? 0) < current.minSubtotalPaise) {
      throw new CartTransitionError("THRESHOLD_NOT_MET", "Participant or restaurant minimum was not met");
    }
    const paymentWindowMinutes = context.paymentWindowMinutes ?? DEFAULT_CONFIG.paymentWindowMinutes;
    if (!Number.isInteger(paymentWindowMinutes) || paymentWindowMinutes <= 0) throw new CartTransitionError("INVALID_WINDOW_CONFIG", "Payment window must be a positive integer number of minutes");
    const updated: CartState = { ...current, status: next, lockedAt: context.now, paymentDeadline: context.now + paymentWindowMinutes * 60_000, version: current.version + 1 };
    return result(current, updated, context);
  }
  if (current.status === "OPEN" && next === "EXPIRED_UNDERFILLED") {
    if (current.closesAt === null || context.now < current.closesAt) throw new CartTransitionError("WINDOW_NOT_CLOSED", "The cart window has not closed");
    if ((context.participantCount ?? 0) >= current.minParticipants && (context.subtotalPaise ?? 0) >= current.minSubtotalPaise) {
      throw new CartTransitionError("THRESHOLD_NOT_MET", "A cart that met its threshold must be locked");
    }
  }
  if ((current.status === "LOCKED" || current.status === "PLACED") && next === "PLACED" && !context.allPaymentsSettled) {
    throw new CartTransitionError("PAYMENTS_PENDING", "Every participant must settle before order placement");
  }
  return result(current, { ...current, status: next, version: current.version + 1 }, context);
}

export function extendCart(current: CartState, actorIsHost: boolean, minutes: number, context: CartContext, maxMinutes = 5): CartTransition {
  const thresholdsMet = (context.participantCount ?? 0) >= current.minParticipants && (context.subtotalPaise ?? 0) >= current.minSubtotalPaise;
  if (current.status !== "OPEN" || !actorIsHost || current.extendedAt !== null || current.closesAt === null || context.now >= current.closesAt || thresholdsMet || minutes <= 0 || minutes > maxMinutes) {
    throw new CartTransitionError("EXTENSION_NOT_ALLOWED", "Cart can only be extended once by its host while below threshold");
  }
  const updated: CartState = { ...current, closesAt: current.closesAt + minutes * 60_000, extendedAt: context.now, version: current.version + 1 };
  return result(current, updated, context);
}

function result(previous: CartState, cart: CartState, context: CartContext): CartTransition {
  return {
    cart,
    audit: { entityType: "SharedCart", entityId: cart.id, action: "CART_TRANSITION", fromState: previous.status, toState: cart.status, actorId: context.actorId, at: context.now },
    event: { type: "cart.status", cartId: cart.id, status: cart.status, version: cart.version, at: context.now },
  };
}

