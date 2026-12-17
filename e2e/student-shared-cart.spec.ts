import { execFileSync } from "node:child_process";
import path from "node:path";
import process from "node:process";
import { expect, test, type Page } from "@playwright/test";

async function signInAndChooseHostel(page: Page, email: string, name: string): Promise<void> {
  await page.goto("/login");
  const campus = page.getByLabel("Campus");
  await expect(campus.locator("option")).toHaveCount(2);
  await expect(campus).toHaveValue(/.+/);
  await campus.selectOption(email.endsWith("@vit.ac.in") ? "campus-vit" : "campus-iitb");
  await expect(campus).toHaveValue(email.endsWith("@vit.ac.in") ? "campus-vit" : "campus-iitb");
  await page.getByLabel("Your name").fill(name);
  await page.getByLabel("College email").fill(email);
  await page.getByRole("button", { name: /Continue with email/ }).click();
  await expect(page.getByRole("status")).toContainText("Development code: 123456");
  await page.getByLabel("Six-digit code").fill("123456");
  await page.getByRole("button", { name: /Verify and sign in/ }).click();
  await page.waitForURL("**/onboarding");
  const hostelSelect = page.getByLabel("Hostel or block");
  await expect(hostelSelect.locator("option")).toHaveCount(4);
  const hostelOptions = await hostelSelect.locator("option").evaluateAll((options) => options.map((option) => (option as HTMLOptionElement).value));
  const firstHostel = hostelOptions.find(Boolean);
  expect(firstHostel).toBeDefined();
  await hostelSelect.selectOption(firstHostel!);
  const continueButton = page.getByRole("button", { name: /Continue to hostel pulse/ });
  await expect(continueButton).toBeEnabled();
  await continueButton.click();
  await page.waitForURL("**/home");
}

async function watchBrowserErrors(page: Page, errors: string[]): Promise<void> {
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("pageerror", (error) => errors.push(error.message));
}

test("students join, pay, and track one hostel cart", async ({ browser }) => {
  const browserErrors: string[] = [];
  const hostContext = await browser.newContext();
  const hostPage = await hostContext.newPage();
  await watchBrowserErrors(hostPage, browserErrors);
  const suffix = `${Date.now()}-${Math.floor(Math.random() * 100_000)}`;
  await signInAndChooseHostel(hostPage, `e2e-host-${suffix}@iitb.ac.in`, "E2E Host");

  await hostPage.getByRole("link", { name: "Browse food" }).click();
  const restaurantsResponse = await hostPage.request.get("/api/v1/restaurants");
  expect(restaurantsResponse.ok()).toBeTruthy();
  const restaurants = (await restaurantsResponse.json() as { data: { id: string; minimumPaise: number }[] }).data;
  const restaurant = restaurants.find((candidate) => candidate.minimumPaise === 0);
  expect(restaurant).toBeDefined();
  await hostPage.locator(`a[href="/browse/${restaurant!.id}"]`).click();
  await hostPage.getByRole("button", { name: /^Add one / }).first().click();
  await hostPage.getByRole("button", { name: /Open a hostel cart/ }).click();
  await hostPage.waitForURL(/\/cart\/[A-Za-z0-9]+$/);
  const cartId = new URL(hostPage.url()).pathname.split("/").at(-1)!;
  await expect(hostPage.getByText("Shared cart room")).toBeVisible();
  await expect(hostPage.getByText(/\d{2}:\d{2}/).first()).toBeVisible();

  const outsiderContext = await browser.newContext();
  const outsiderPage = await outsiderContext.newPage();
  await watchBrowserErrors(outsiderPage, browserErrors);
  await signInAndChooseHostel(outsiderPage, `e2e-outsider-${suffix}@vit.ac.in`, "E2E Outsider");
  const outsiderResponse = await outsiderPage.request.get(`/api/v1/carts/${cartId}`);
  expect(outsiderResponse.status()).toBe(403);
  await outsiderContext.close();

  const peerContext = await browser.newContext();
  const peerPage = await peerContext.newPage();
  await watchBrowserErrors(peerPage, browserErrors);
  await signInAndChooseHostel(peerPage, `e2e-peer-${suffix}@iitb.ac.in`, "E2E Peer");
  await peerPage.goto(`/cart/${cartId}`);
  await peerPage.getByRole("button", { name: /Join this cart/ }).click();
  await peerPage.getByRole("heading", { name: "Add from the menu" }).locator("..").getByRole("button").first().click();

  const cartResponse = await peerPage.request.get(`/api/v1/carts/${cartId}`);
  expect(cartResponse.ok()).toBeTruthy();
  const cart = (await cartResponse.json() as {
    data: {
      participants: { id: string }[];
      fees: { totalPaise: number; participants: { totalPaise: number }[] };
    };
  }).data;
  expect(cart.participants).toHaveLength(2);
  expect(cart.fees.participants.reduce((total, participant) => total + participant.totalPaise, 0)).toBe(cart.fees.totalPaise);
  await expect(hostPage.getByText("2 joined")).toBeVisible();

  execFileSync(process.execPath, [path.resolve("packages/db/scripts/close-e2e-cart.mjs"), cartId], { stdio: "pipe" });
  await hostPage.reload();
  const lockResults = await Promise.all([
    hostPage.request.post(`/api/v1/carts/${cartId}/lock`),
    hostPage.request.post(`/api/v1/carts/${cartId}/lock`),
  ]);
  expect(lockResults.every((response) => response.ok() || response.status() === 409)).toBeTruthy();
  expect(lockResults.some((response) => response.ok())).toBeTruthy();
  await hostPage.reload();
  await expect(hostPage.getByText("LOCKED", { exact: true })).toBeVisible();
  const hostProfile = await hostPage.request.get("/api/v1/me");
  const hostUserId = (await hostProfile.json() as { data: { id: string } }).data.id;
  const hostPaymentPath = `/api/v1/carts/${cartId}/payments`;
  const hostPaymentKey = `payment:${cartId}:${hostUserId}`;
  const hostPayments = await Promise.all([
    hostPage.request.post(hostPaymentPath, { headers: { "Idempotency-Key": hostPaymentKey }, data: { simulateFailure: false } }),
    hostPage.request.post(hostPaymentPath, { headers: { "Idempotency-Key": hostPaymentKey }, data: { simulateFailure: false } }),
  ]);
  expect(hostPayments.every((response) => response.ok() || response.status() === 409)).toBeTruthy();
  expect(hostPayments.some((response) => response.ok())).toBeTruthy();
  const afterHostPayment = await hostPage.request.get(`/api/v1/carts/${cartId}`);
  const hostCart = (await afterHostPayment.json() as { data: { participants: { id: string; paymentStatus: string; paidPaise: number }[]; order: unknown } }).data;
  expect(hostCart.participants.find((participant) => participant.id === hostUserId)?.paymentStatus).toBe("PAID");
  expect(hostCart.order).toBeNull();

  await peerPage.reload();
  const peerProfile = await peerPage.request.get("/api/v1/me");
  const peerUserId = (await peerProfile.json() as { data: { id: string } }).data.id;
  const peerPaymentPath = `/api/v1/carts/${cartId}/payments`;
  const peerPaymentKey = `payment:${cartId}:${peerUserId}`;
  const confirmPaymentButton = peerPage.getByRole("button", { name: /Confirm mock payment/ });
  await expect(confirmPaymentButton).toBeVisible();
  const peerPaymentRequestPromise = peerPage.waitForRequest((request) => request.url().includes(peerPaymentPath));
  const peerPaymentResponsePromise = peerPage.waitForResponse((response) => response.url().includes(peerPaymentPath));
  const peerClick = confirmPaymentButton.click();
  await peerPaymentRequestPromise;
  const duplicatePeerPayment = peerPage.request.post(peerPaymentPath, { headers: { "Idempotency-Key": peerPaymentKey }, data: { simulateFailure: false } });
  const [peerPaymentResponse, duplicatePaymentResponse] = await Promise.all([peerPaymentResponsePromise, duplicatePeerPayment]);
  await peerClick;
  expect([peerPaymentResponse.status(), duplicatePaymentResponse.status()].every((status) => status === 200 || status === 409)).toBeTruthy();
  const paymentBodies = await Promise.all([peerPaymentResponse, duplicatePaymentResponse].filter((response) => response.ok()).map(async (response) => await response.json() as { data: { order: { id: string; status: string } | null } }));
  const orders = paymentBodies.flatMap((body) => body.data.order ? [body.data.order] : []);
  expect(orders.length).toBeGreaterThan(0);
  expect(new Set(orders.map((order) => order.id)).size).toBe(1);
  const payment = orders[0]!;
  expect(payment.status).toBe("PLACED");
  const countOutput = execFileSync(process.execPath, [path.resolve("packages/db/scripts/assert-e2e-cart.mjs"), cartId], { encoding: "utf8" });
  const persistedCounts = JSON.parse(countOutput) as { paymentAuditCount: number; orderCount: number };
  expect(persistedCounts.paymentAuditCount).toBe(2);
  expect(persistedCounts.orderCount).toBe(1);
  await peerPage.reload();
  await expect(peerPage.getByText("Order tracking")).toBeVisible();

  let trackingStatus = "PLACED";
  for (let attempt = 0; attempt < 4 && trackingStatus !== "DELIVERED"; attempt += 1) {
  const trackingResponse = await peerPage.request.get(`/api/v1/orders/${payment.id}/tracking`);
    expect(trackingResponse.ok()).toBeTruthy();
    trackingStatus = (await trackingResponse.json() as { data: { status: string } }).data.status;
  }
  expect(trackingStatus).toBe("DELIVERED");
  await hostPage.reload();
  await expect(hostPage.getByText("DELIVERED", { exact: true })).toBeVisible();
  expect(browserErrors).toEqual([]);

  await peerContext.close();
  await hostContext.close();
});



