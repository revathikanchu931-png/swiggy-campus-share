import { expect, request as apiRequest, test, type APIRequestContext } from "@playwright/test";

type Method = "GET" | "POST" | "PATCH" | "DELETE";
interface RouteCase { method: Method; path: string }

const protectedRoutes: RouteCase[] = [
  { method: "POST", path: "/api/v1/admin/events/auth-check/approve" },
  { method: "POST", path: "/api/v1/admin/events/auth-check/reject" },
  { method: "PATCH", path: "/api/v1/admin/fraud/auth-check" },
  { method: "PATCH", path: "/api/v1/admin/hostels/auth-check" },
  { method: "POST", path: "/api/v1/admin/mess-menus/auth-check/approve" },
  { method: "POST", path: "/api/v1/admin/mess-menus/auth-check/reject" },
  { method: "GET", path: "/api/v1/admin/moderation" },
  { method: "GET", path: "/api/v1/carts" },
  { method: "POST", path: "/api/v1/carts" },
  { method: "GET", path: "/api/v1/carts/auth-check" },
  { method: "POST", path: "/api/v1/carts/auth-check/extend" },
  { method: "POST", path: "/api/v1/carts/auth-check/items" },
  { method: "DELETE", path: "/api/v1/carts/auth-check/items/auth-item" },
  { method: "POST", path: "/api/v1/carts/auth-check/join" },
  { method: "POST", path: "/api/v1/carts/auth-check/lock" },
  { method: "POST", path: "/api/v1/carts/auth-check/payments" },
  { method: "POST", path: "/api/v1/carts/auth-check/rewards" },
  { method: "GET", path: "/api/v1/carts/auth-check/stream" },
  { method: "GET", path: "/api/v1/events" },
  { method: "POST", path: "/api/v1/events" },
  { method: "GET", path: "/api/v1/home" },
  { method: "GET", path: "/api/v1/me" },
  { method: "PATCH", path: "/api/v1/me" },
  { method: "POST", path: "/api/v1/me/delete" },
  { method: "GET", path: "/api/v1/me/export" },
  { method: "GET", path: "/api/v1/me/settings" },
  { method: "PATCH", path: "/api/v1/me/settings" },
  { method: "GET", path: "/api/v1/mess-menus" },
  { method: "POST", path: "/api/v1/mess-menus" },
  { method: "POST", path: "/api/v1/mess-menus/auth-check/votes" },
  { method: "GET", path: "/api/v1/ops/config" },
  { method: "PATCH", path: "/api/v1/ops/config" },
  { method: "GET", path: "/api/v1/ops/metrics" },
  { method: "POST", path: "/api/v1/ops/simulate" },
  { method: "GET", path: "/api/v1/orders" },
  { method: "GET", path: "/api/v1/orders/auth-check/tracking" },
  { method: "PATCH", path: "/api/v1/restaurant/batches/auth-check" },
  { method: "PATCH", path: "/api/v1/restaurant/capacity" },
  { method: "GET", path: "/api/v1/restaurant/feed" },
  { method: "POST", path: "/api/v1/restaurant/preprep/auth-check/accuracy" },
  { method: "GET", path: "/api/v1/restaurants" },
  { method: "GET", path: "/api/v1/restaurants/auth-check/menu" },
  { method: "GET", path: "/api/v1/rewards" },
];

const roleRestrictedRoutes: Record<string, RouteCase[]> = {
  CAMPUS_ADMIN: [
    { method: "POST", path: "/api/v1/admin/events/auth-check/approve" },
    { method: "POST", path: "/api/v1/admin/events/auth-check/reject" },
    { method: "PATCH", path: "/api/v1/admin/fraud/auth-check" },
    { method: "PATCH", path: "/api/v1/admin/hostels/auth-check" },
    { method: "POST", path: "/api/v1/admin/mess-menus/auth-check/approve" },
    { method: "POST", path: "/api/v1/admin/mess-menus/auth-check/reject" },
    { method: "GET", path: "/api/v1/admin/moderation" },
  ],
  RESTAURANT: [
    { method: "PATCH", path: "/api/v1/restaurant/batches/auth-check" },
    { method: "PATCH", path: "/api/v1/restaurant/capacity" },
    { method: "GET", path: "/api/v1/restaurant/feed" },
    { method: "POST", path: "/api/v1/restaurant/preprep/auth-check/accuracy" },
  ],
  SWIGGY_OPS: [
    { method: "GET", path: "/api/v1/ops/config" },
    { method: "PATCH", path: "/api/v1/ops/config" },
    { method: "GET", path: "/api/v1/ops/metrics" },
    { method: "POST", path: "/api/v1/ops/simulate" },
  ],
};

async function send(client: APIRequestContext, route: RouteCase) {
  return client.fetch(route.path, {
    method: route.method,
    ...(route.method === "GET" ? {} : { data: {} }),
  });
}

async function signIn(email: string): Promise<APIRequestContext> {
  const client = await apiRequest.newContext({ baseURL: "http://localhost:3100" });
  const otpResponse = await client.post("/api/v1/auth/request-otp", { data: { email } });
  expect(otpResponse.status(), "OTP request for " + email).toBe(200);
  const otpPayload = await otpResponse.json() as { data: { campus: { id: string } } };
  const verifyResponse = await client.post("/api/v1/auth/verify-otp", {
    data: { email, campusId: otpPayload.data.campus.id, code: "123456" },
  });
  expect(verifyResponse.status(), "OTP verification for " + email).toBe(200);
  return client;
}

test("every protected API method rejects anonymous requests", async () => {
  const anonymous = await apiRequest.newContext({ baseURL: "http://localhost:3100" });
  try {
    for (const route of protectedRoutes) {
      const response = await send(anonymous, route);
      const body = await response.json() as { error?: { code?: string } };
      expect(response.status(), route.method + " " + route.path).toBe(401);
      expect(body.error?.code, route.method + " " + route.path).toBe("UNAUTHENTICATED");
    }
  } finally {
    await anonymous.dispose();
  }
});

test("OpenAPI documents every protected API method", async () => {
  const client = await apiRequest.newContext({ baseURL: "http://localhost:3100" });
  try {
    const response = await client.get("/api/openapi.json");
    expect(response.status()).toBe(200);
    const document = await response.json() as { paths: Record<string, Record<string, unknown>> };
    expect(document.paths["/api/metrics"]?.get).toBeDefined();
    for (const route of protectedRoutes) {
      const path = route.path.replaceAll("auth-check", "{id}").replace("auth-item", "{itemId}");
      expect(document.paths[path]?.[route.method.toLowerCase()], route.method + " " + path).toBeDefined();
    }
  } finally {
    await client.dispose();
  }
});

test("process metrics return a minimal diagnostic snapshot", async () => {
  const client = await apiRequest.newContext({ baseURL: "http://localhost:3100" });
  try {
    const response = await client.get("/api/metrics");
    expect(response.status()).toBe(200);
    const metrics = await response.json() as { status: string; uptimeSeconds: number; memoryBytes: Record<string, number> };
    expect(metrics.status).toBe("ok");
    expect(metrics.uptimeSeconds).toBeGreaterThan(0);
    expect(metrics.memoryBytes.residentSet).toBeGreaterThan(0);
    expect(metrics.memoryBytes.heapUsed).toBeGreaterThan(0);
  } finally {
    await client.dispose();
  }
});

test("role-restricted APIs reject students and accept their designated demo role", async () => {
  const student = await signIn("student1@iitb.ac.in");
  const admin = await signIn("admin@iitb.ac.in");
  const restaurant = await signIn("partner@iitb.ac.in");
  const ops = await signIn("ops@iitb.ac.in");
  try {
    for (const routes of Object.values(roleRestrictedRoutes)) {
      for (const route of routes) {
        const response = await send(student, route);
        expect(response.status(), "STUDENT must be rejected by " + route.method + " " + route.path).toBe(403);
      }
    }

    for (const [role, client, route] of [
      ["CAMPUS_ADMIN", admin, { method: "GET", path: "/api/v1/admin/moderation" }],
      ["RESTAURANT", restaurant, { method: "GET", path: "/api/v1/restaurant/feed" }],
      ["SWIGGY_OPS", ops, { method: "GET", path: "/api/v1/ops/metrics" }],
    ] as const) {
      const response = await send(client, route);
      expect(response.status(), role + " dashboard route").toBe(200);
    }
  } finally {
    await Promise.all([student.dispose(), admin.dispose(), restaurant.dispose(), ops.dispose()]);
  }
});
