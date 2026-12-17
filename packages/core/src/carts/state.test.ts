import { describe, expect, it } from "vitest";
import { CartTransitionError, extendCart, transitionCart, type CartState } from "./state.js";

const base: CartState = { id: "cart-1", status: "DRAFT", version: 0, opensAt: null, closesAt: null, extendedAt: null, lockedAt: null, paymentDeadline: null, minParticipants: 2, minSubtotalPaise: 10000 };
const context = { now: 1000, actorId: "user-1" };

describe("cart lifecycle", () => {
  it("opens a fixed 15-minute window and emits audit and event data", () => {
    const result = transitionCart(base, "OPEN", context);
    expect(result.cart.closesAt).toBe(901000);
    expect(result.cart.version).toBe(1);
    expect(result.audit.toState).toBe("OPEN");
    expect(result.event.cartId).toBe("cart-1");
    expect(transitionCart(base, "OPEN", { ...context, cartWindowMinutes: 10 }).cart.closesAt).toBe(601000);
    expect(transitionCart(base, "OPEN", { ...context, cartWindowMinutes: 20 }).cart.closesAt).toBe(1201000);
    expect(() => transitionCart(base, "OPEN", { ...context, cartWindowMinutes: 9 })).toThrowError(/between 10 and 20/);
  });
  it("blocks illegal transitions and stale versions", () => {
    expect(() => transitionCart(base, "DELIVERED", context)).toThrow(CartTransitionError);
    expect(() => transitionCart(base, "OPEN", { ...context, expectedVersion: 2 })).toThrowError(/changed/);
  });
  it("requires a closed window and threshold before locking", () => {
    const open = transitionCart(base, "OPEN", context).cart;
    expect(() => transitionCart(open, "LOCKED", { ...context, now: 2000, participantCount: 2, subtotalPaise: 20000 })).toThrowError(/still accepting/);
    expect(() => transitionCart(open, "LOCKED", { ...context, now: 902000, participantCount: 1, subtotalPaise: 20000 })).toThrowError(/minimum/);
    const locked = transitionCart(open, "LOCKED", { ...context, now: 902000, participantCount: 2, subtotalPaise: 10000 });
    expect(locked.cart.status).toBe("LOCKED");
    expect(locked.cart.paymentDeadline).toBe(1082000);
  });
  it("expires underfilled carts and requires payments for placement", () => {
    const open = transitionCart(base, "OPEN", context).cart;
    expect(transitionCart(open, "EXPIRED_UNDERFILLED", { ...context, now: 901001, participantCount: 1, subtotalPaise: 1 }).cart.status).toBe("EXPIRED_UNDERFILLED");
    const locked = transitionCart(open, "LOCKED", { ...context, now: 901001, participantCount: 2, subtotalPaise: 10000 }).cart;
    expect(() => transitionCart(locked, "PLACED", context)).toThrowError(/settle/);
    expect(transitionCart(locked, "PLACED", { ...context, allPaymentsSettled: true }).cart.status).toBe("PLACED");
    expect(() => transitionCart(open, "EXPIRED_UNDERFILLED", { ...context, now: 901001, participantCount: 2, subtotalPaise: 10000 })).toThrowError(/must be locked/);
  });
  it("allows the host one bounded extension only while under threshold", () => {
    const open = transitionCart(base, "OPEN", context).cart;
    const extension = extendCart(open, true, 5, { ...context, participantCount: 1 });
    expect(extension.cart.closesAt).toBe((open.closesAt ?? 0) + 300000);
    expect(() => extendCart(extension.cart, true, 5, { ...context, participantCount: 1 })).toThrow(CartTransitionError);
    expect(() => extendCart(open, false, 5, { ...context, participantCount: 1 })).toThrow(CartTransitionError);
    expect(() => extendCart(open, true, 6, { ...context, participantCount: 1 })).toThrow(CartTransitionError);
    expect(() => extendCart(open, true, 1, { ...context, participantCount: 2, subtotalPaise: 20000 })).toThrow(CartTransitionError);
  });
});
