import { execFileSync } from "node:child_process";
import path from "node:path";
import process from "node:process";
import { expect, request as apiRequest, test } from "@playwright/test";

async function signIn() {
  const client = await apiRequest.newContext({ baseURL: "http://localhost:3100" });
  const email = "student1@iitb.ac.in";
  const otpResponse = await client.post("/api/v1/auth/request-otp", { data: { email } });
  expect(otpResponse.status()).toBe(200);
  const otp = await otpResponse.json() as { data: { campus: { id: string } } };
  const verifyResponse = await client.post("/api/v1/auth/verify-otp", { data: { email, campusId: otp.data.campus.id, code: "123456" } });
  expect(verifyResponse.status()).toBe(200);
  return client;
}

test("underfilled carts expire without charging participants", async () => {
  const client = await signIn();
  try {
    const menuResponse = await client.get("/api/v1/restaurants/restaurant-02/menu");
    expect(menuResponse.status()).toBe(200);
    const menu = (await menuResponse.json() as { data: { items: { id: string }[] } }).data;
    const itemId = menu.items[0]?.id;
    expect(itemId).toBeTruthy();

    const cartResponse = await client.post("/api/v1/carts", {
      headers: { "Idempotency-Key": "underfilled-e2e-" + Date.now() },
      data: { restaurantId: "restaurant-02", minParticipants: 2, minSubtotalPaise: 1 },
    });
    expect(cartResponse.status()).toBe(200);
    const cartId = ((await cartResponse.json()) as { data: { id: string } }).data.id;
    const itemResponse = await client.post("/api/v1/carts/" + cartId + "/items", { data: { menuItemId: itemId, qty: 1, notes: "" } });
    expect(itemResponse.status()).toBe(200);

    execFileSync(process.execPath, [path.resolve("packages/db/scripts/close-e2e-cart.mjs"), cartId], { stdio: "pipe" });
    const lockResponse = await client.post("/api/v1/carts/" + cartId + "/lock");
    expect(lockResponse.status()).toBe(200);
    const closed = (await lockResponse.json() as { data: { status: string; participants: { paymentStatus: string; paidPaise: number }[]; order: unknown } }).data;
    expect(closed.status).toBe("EXPIRED_UNDERFILLED");
    expect(closed.participants.every((participant) => participant.paymentStatus === "PENDING" && participant.paidPaise === 0)).toBeTruthy();
    expect(closed.order).toBeNull();

    const paymentResponse = await client.post("/api/v1/carts/" + cartId + "/payments", {
      headers: { "Idempotency-Key": "underfilled-payment-" + cartId },
      data: { simulateFailure: false },
    });
    expect(paymentResponse.status()).toBe(409);
    const refreshed = await client.get("/api/v1/carts/" + cartId);
    const afterPayment = (await refreshed.json() as { data: { status: string; participants: { paymentStatus: string; paidPaise: number }[]; order: unknown } }).data;
    expect(afterPayment.status).toBe("EXPIRED_UNDERFILLED");
    expect(afterPayment.participants.every((participant) => participant.paymentStatus === "PENDING" && participant.paidPaise === 0)).toBeTruthy();
    expect(afterPayment.order).toBeNull();
  } finally {
    await client.dispose();
  }
});
