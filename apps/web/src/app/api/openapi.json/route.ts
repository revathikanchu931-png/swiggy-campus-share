import { NextResponse } from "next/server";
import { z } from "zod";
import { zodToJsonSchema } from "zod-to-json-schema";
import { AccountDeleteSchema, AdminFraudReviewSchema, AdminHostelUpdateSchema, CartExtensionSchema, CartItemSchema, CartPaymentSchema, CartRewardsSchema, CampusEventSubmitSchema, CreateCartSchema, MessMenuSubmitSchema, MessMenuVoteSchema, OnboardingSchema, OpsConfigSchema, PreprepAccuracySchema, RequestOtpSchema, RestaurantBatchAcceptSchema, RestaurantCapacitySchema, SettingsSchema, SharingSimulationSchema, VerifyOtpSchema } from "@/lib/api-contracts";

const contracts = [
  ["RequestOtp", RequestOtpSchema], ["VerifyOtp", VerifyOtpSchema], ["Onboarding", OnboardingSchema], ["CreateCart", CreateCartSchema],
  ["CartItem", CartItemSchema], ["CartPayment", CartPaymentSchema], ["CartRewards", CartRewardsSchema], ["CartExtension", CartExtensionSchema], ["MessMenuSubmit", MessMenuSubmitSchema],
  ["MessMenuVote", MessMenuVoteSchema], ["CampusEventSubmit", CampusEventSubmitSchema], ["Settings", SettingsSchema], ["OpsConfig", OpsConfigSchema], ["SharingSimulation", SharingSimulationSchema],
  ["AccountDelete", AccountDeleteSchema], ["AdminFraudReview", AdminFraudReviewSchema], ["AdminHostelUpdate", AdminHostelUpdateSchema],
  ["RestaurantCapacity", RestaurantCapacitySchema], ["RestaurantBatchAccept", RestaurantBatchAcceptSchema], ["PreprepAccuracy", PreprepAccuracySchema],
] as const;

const ResponseSchema = z.object({ data: z.unknown(), requestId: z.string() });
const ErrorSchema = z.object({ error: z.object({ code: z.string(), message: z.string(), details: z.unknown().nullable(), requestId: z.string() }) });
const schema = (value: z.ZodType, name: string): object => zodToJsonSchema(value, { name, target: "openApi3", $refStrategy: "none" });
const schemas = Object.fromEntries([...contracts.map(([name, value]) => [name, schema(value, name)]), ["ApiResponse", schema(ResponseSchema, "ApiResponse")], ["ApiError", schema(ErrorSchema, "ApiError")]]);
const success = { description: "Successful response", content: { "application/json": { schema: { $ref: "#/components/schemas/ApiResponse" } } } };
const failure = { description: "Consistent error envelope", content: { "application/json": { schema: { $ref: "#/components/schemas/ApiError" } } } };

interface OperationInput { id: string; summary: string; schema?: string; secure?: boolean; pathId?: boolean; pathParams?: string[]; roles?: string[]; query?: { name: string; schema: object; required?: boolean }[]; responseContent?: Record<string, object> }
function operation(method: string, input: OperationInput): object {
  const pathParameters = (input.pathParams ?? (input.pathId ? ["id"] : [])).map((name) => ({ name, in: "path", required: true, schema: { type: "string" } }));
  return {
    operationId: input.id,
    summary: input.summary,
    ...(input.secure ? { security: [{ CampusSessionCookie: [] }] } : {}),
    ...(input.roles ? { "x-required-roles": input.roles } : {}),
    ...(pathParameters.length || input.query ? { parameters: [...pathParameters, ...(input.query ?? []).map((entry) => ({ ...entry, in: "query" }))] } : {}),
    ...(input.schema ? { requestBody: { required: true, content: { "application/json": { schema: { $ref: `#/components/schemas/${input.schema}` } } } } } : {}),
    responses: { "200": input.responseContent ? { description: "Successful server-sent event stream", content: input.responseContent } : success, "400": failure, "401": failure, "403": failure, "409": failure, "500": failure },
    "x-http-method": method,
  };
}

const paths: Record<string, Record<string, object>> = {
  "/api/v1/auth/request-otp": { post: operation("POST", { id: "requestOtp", summary: "Request a development or provider sign-in code", schema: "RequestOtp" }) },
  "/api/v1/auth/verify-otp": { post: operation("POST", { id: "verifyOtp", summary: "Verify a campus sign-in code", schema: "VerifyOtp" }) },
  "/api/v1/auth/logout": { post: operation("POST", { id: "logout", summary: "Clear the current session cookie" }) },
  "/api/v1/campuses": { get: operation("GET", { id: "listCampuses", summary: "List participating campuses" }) },
  "/api/v1/me": { get: operation("GET", { id: "getProfile", summary: "Get the signed-in profile", secure: true }), patch: operation("PATCH", { id: "completeOnboarding", summary: "Set campus and hostel preferences", schema: "Onboarding", secure: true }) },
  "/api/v1/me/settings": { get: operation("GET", { id: "getSettings", summary: "Read privacy and notification settings", secure: true }), patch: operation("PATCH", { id: "updateSettings", summary: "Update privacy and notification settings", schema: "Settings", secure: true }) },
  "/api/v1/me/export": { get: operation("GET", { id: "exportUserData", summary: "Export the signed-in user's data", secure: true }) },
  "/api/v1/me/delete": { post: operation("POST", { id: "deleteUserData", summary: "Anonymize the signed-in account", schema: "AccountDelete", secure: true }) },
  "/api/v1/carts": { get: operation("GET", { id: "listCarts", summary: "List open carts for the signed-in hostel", secure: true }), post: operation("POST", { id: "createCart", summary: "Open a shared cart", schema: "CreateCart", secure: true }) },
  "/api/v1/carts/{id}": { get: operation("GET", { id: "getCart", summary: "Read a shared cart", secure: true, pathId: true }) },
  "/api/v1/carts/{id}/extend": { post: operation("POST", { id: "extendCart", summary: "Extend a cart once by up to five minutes", schema: "CartExtension", secure: true, pathId: true }) },
  "/api/v1/carts/{id}/join": { post: operation("POST", { id: "joinCart", summary: "Join an open shared cart", secure: true, pathId: true }) },
  "/api/v1/carts/{id}/items": { post: operation("POST", { id: "addCartItem", summary: "Add or update your own menu item", schema: "CartItem", secure: true, pathId: true }) },
  "/api/v1/carts/{id}/items/{itemId}": { delete: operation("DELETE", { id: "removeCartItem", summary: "Remove your own item from an open cart", secure: true, pathParams: ["id", "itemId"] }) },
  "/api/v1/carts/{id}/lock": { post: operation("POST", { id: "closeCart", summary: "Close the cart and verify participation and subtotal thresholds", secure: true, pathId: true }) },
  "/api/v1/carts/{id}/payments": { post: operation("POST", { id: "payCartShare", summary: "Confirm an idempotent mock payment", schema: "CartPayment", secure: true, pathId: true }) },
  "/api/v1/carts/{id}/rewards": { post: operation("POST", { id: "setRewardRedemption", summary: "Set reward points for your cart share", schema: "CartRewards", secure: true, pathId: true }) },
  "/api/v1/carts/{id}/stream": { get: operation("GET", { id: "streamCartUpdates", summary: "Receive shared-cart events through SSE", secure: true, pathId: true, responseContent: { "text/event-stream": { schema: { type: "string" } } } }) },
  "/api/v1/home": { get: operation("GET", { id: "getHostelPulse", summary: "Read the signed-in student's hostel demand pulse", secure: true }) },
  "/api/v1/orders": { get: operation("GET", { id: "listOrders", summary: "List the signed-in student's group orders", secure: true }) },
  "/api/v1/orders/{id}/tracking": { get: operation("GET", { id: "trackOrder", summary: "Read an order's tracking timeline", secure: true, pathId: true }) },
  "/api/v1/rewards": { get: operation("GET", { id: "getRewards", summary: "Read reward balance and ledger", secure: true }) },
  "/api/v1/restaurants": { get: operation("GET", { id: "searchRestaurants", summary: "Search serviceable campus restaurants", secure: true, query: [{ name: "query", schema: { type: "string" } }, { name: "cuisine", schema: { type: "string" } }, { name: "vegOnly", schema: { type: "boolean" } }] }) },
  "/api/v1/restaurants/{id}/menu": { get: operation("GET", { id: "getRestaurantMenu", summary: "Fetch a restaurant menu", secure: true, pathId: true }) },
  "/api/v1/mess-menus": { get: operation("GET", { id: "listMessMenus", summary: "Read hostel mess-menu signals", secure: true }), post: operation("POST", { id: "submitMessMenu", summary: "Submit a menu for independent verification", schema: "MessMenuSubmit", secure: true }) },
  "/api/v1/mess-menus/{id}/votes": { post: operation("POST", { id: "voteOnMessMenu", summary: "Rate menu taste and accuracy", schema: "MessMenuVote", secure: true, pathId: true }) },
  "/api/v1/events": { get: operation("GET", { id: "listEvents", summary: "Read verified campus events", secure: true }), post: operation("POST", { id: "submitEvent", summary: "Submit an event for campus review", schema: "CampusEventSubmit", secure: true }) },
  "/api/v1/admin/moderation": { get: operation("GET", { id: "getModerationQueue", summary: "Read the campus moderation and fraud queue", secure: true, roles: ["CAMPUS_ADMIN"] }) },
  "/api/v1/admin/events/{id}/approve": { post: operation("POST", { id: "approveCampusEvent", summary: "Approve a campus event", secure: true, pathId: true, roles: ["CAMPUS_ADMIN"] }) },
  "/api/v1/admin/events/{id}/reject": { post: operation("POST", { id: "rejectCampusEvent", summary: "Reject a campus event", secure: true, pathId: true, roles: ["CAMPUS_ADMIN"] }) },
  "/api/v1/admin/mess-menus/{id}/approve": { post: operation("POST", { id: "approveMessMenu", summary: "Approve a mess menu signal", secure: true, pathId: true, roles: ["CAMPUS_ADMIN"] }) },
  "/api/v1/admin/mess-menus/{id}/reject": { post: operation("POST", { id: "rejectMessMenu", summary: "Reject a mess menu signal", secure: true, pathId: true, roles: ["CAMPUS_ADMIN"] }) },
  "/api/v1/admin/fraud/{id}": { patch: operation("PATCH", { id: "reviewFraudFlag", summary: "Resolve or dismiss a fraud flag", schema: "AdminFraudReview", secure: true, pathId: true, roles: ["CAMPUS_ADMIN"] }) },
  "/api/v1/admin/hostels/{id}": { patch: operation("PATCH", { id: "updateHostel", summary: "Update a campus hostel curfew or drop point", schema: "AdminHostelUpdate", secure: true, pathId: true, roles: ["CAMPUS_ADMIN"] }) },
  "/api/v1/restaurant/feed": { get: operation("GET", { id: "getRestaurantFeed", summary: "Read incoming orders and advisory prep signals", secure: true, roles: ["RESTAURANT"] }) },
  "/api/v1/restaurant/capacity": { patch: operation("PATCH", { id: "setRestaurantCapacity", summary: "Set restaurant capacity per slot", schema: "RestaurantCapacity", secure: true, roles: ["RESTAURANT"] }) },
  "/api/v1/restaurant/batches/{id}": { patch: operation("PATCH", { id: "acceptRestaurantBatch", summary: "Confirm capacity for an incoming batch", schema: "RestaurantBatchAccept", secure: true, pathId: true, roles: ["RESTAURANT"] }) },
  "/api/v1/restaurant/preprep/{id}/accuracy": { post: operation("POST", { id: "reportPreprepAccuracy", summary: "Record actual prep quantity for an advisory", schema: "PreprepAccuracy", secure: true, pathId: true, roles: ["RESTAURANT"] }) },
  "/api/v1/ops/metrics": { get: operation("GET", { id: "getUnitEconomics", summary: "Read campus unit economics and demand heatmap", secure: true, roles: ["SWIGGY_OPS"] }) },
  "/api/v1/ops/config": { get: operation("GET", { id: "getOpsConfig", summary: "Read Ops controls", secure: true, roles: ["SWIGGY_OPS"] }), patch: operation("PATCH", { id: "updateOpsConfig", summary: "Update Ops controls", schema: "OpsConfig", secure: true, roles: ["SWIGGY_OPS"] }) },
  "/api/v1/ops/simulate": { post: operation("POST", { id: "simulateSharing", summary: "Replay solo and shared order economics", schema: "SharingSimulation", secure: true, roles: ["SWIGGY_OPS"] }) },
  "/api/metrics": { get: operation("GET", { id: "getProcessMetrics", summary: "Read process uptime and memory metrics" }) },
};

const document = {
  openapi: "3.1.0",
  info: { title: "Swiggy Campus Share API", version: "1.0.0", description: "REST and SSE contract for the local-first campus ordering demo. JSON request schemas are generated from the Zod validation schemas used by route handlers." },
  servers: [{ url: "/" }],
  paths,
  components: { securitySchemes: { CampusSessionCookie: { type: "apiKey", in: "cookie", name: "campus_session" } }, schemas },
};

export async function GET(): Promise<NextResponse> {
  const requestId = crypto.randomUUID();
  return NextResponse.json(document, { headers: { "x-request-id": requestId, "cache-control": "public, max-age=300" } });
}

