import { DEFAULT_CONFIG, forecastDemand, generatePreprepRecommendations, minutesUntilLocalCurfew, shouldSendNudge, type CartStatus, type MealType } from "@campus-share/core";
import { prisma, type Prisma } from "@campus-share/db";
import { awardConfiguredReward } from "./rewards.js";
import { persistCartTransition } from "./cart-service.js";
import { publishCartEvent } from "./events.js";
import { assignEligibleCartsToBatches } from "./batching-service.js";
import { readOpsNumber } from "./ops-config.js";
import { getMcpClient } from "./mcp.js";
import { InProcessJobRunner, type JobRunner } from "./job-runner.js";

export { InProcessJobRunner, type JobRunner } from "./job-runner.js";

const paidRefundKey = (cartId: string, userId: string): string => `redemption-refund:${cartId}:${userId}`;

async function refundRewardRedemption(tx: Prisma.TransactionClient, cartId: string, userId: string): Promise<void> {
  const debit = await tx.rewardLedger.findUnique({ where: { idempotencyKey: `redemption:${cartId}:${userId}` } });
  if (!debit || debit.points >= 0 || await tx.rewardLedger.findUnique({ where: { idempotencyKey: paidRefundKey(cartId, userId) }, select: { id: true } })) return;
  await tx.rewardLedger.create({ data: { userId, type: "REDEMPTION_REFUND", points: Math.abs(debit.points), reason: "Refunded reward redemption after payment-window expiry", refId: cartId, idempotencyKey: paidRefundKey(cartId, userId) } });
}

async function expireOpenCarts(): Promise<void> {
  const now = Date.now();
  const due = await prisma.sharedCart.findMany({ where: { status: "OPEN", closesAt: { lte: new Date(now) } }, select: { id: true }, take: 100 });
  for (const { id } of due) {
    const event = await prisma.$transaction(async (tx) => {
      const cart = await tx.sharedCart.findUnique({ where: { id }, include: { participants: true, items: { include: { menuItem: { select: { pricePaise: true } } } } } });
      if (!cart || cart.status !== "OPEN" || !cart.closesAt || cart.closesAt.getTime() > now) return null;
      const participants = cart.participants.filter((participant) => participant.paymentStatus !== "FAILED" && participant.paymentStatus !== "REFUNDED");
      const subtotalPaise = cart.items.reduce((sum, item) => sum + item.qty * item.menuItem.pricePaise, 0);
      const fulfilled = participants.length >= cart.minParticipants && subtotalPaise >= cart.minSubtotalPaise && cart.items.length > 0;
      return persistCartTransition(tx, cart, fulfilled ? "LOCKED" : "EXPIRED_UNDERFILLED", { now, actorId: "system", participantCount: participants.length, subtotalPaise });
    });
    if (event) publishCartEvent(event);
  }
}

async function expirePaymentWindows(): Promise<void> {
  const now = Date.now();
  const due = await prisma.sharedCart.findMany({ where: { status: "LOCKED", paymentDeadline: { lte: new Date(now) } }, select: { id: true }, take: 100 });
  for (const { id } of due) {
    const event = await prisma.$transaction(async (tx) => {
      const cart = await tx.sharedCart.findUnique({ where: { id }, include: { participants: true } });
      if (!cart || cart.status !== "LOCKED" || !cart.paymentDeadline || cart.paymentDeadline.getTime() > now) return null;
      for (const participant of cart.participants.filter((entry) => entry.paymentStatus === "PAID")) await refundRewardRedemption(tx, cart.id, participant.userId);
      await tx.cartParticipant.updateMany({ where: { cartId: cart.id, paymentStatus: "PAID" }, data: { paymentStatus: "REFUNDED", paidPaise: 0 } });
      await tx.cartParticipant.updateMany({ where: { cartId: cart.id, paymentStatus: "PENDING" }, data: { paymentStatus: "FAILED" } });
      return persistCartTransition(tx, cart, "FAILED_PAYMENT", { now, actorId: "system" });
    });
    if (event) publishCartEvent(event);
  }
}

const trackingPath: readonly CartStatus[] = ["PLACED", "PREPARING", "PICKED_UP", "DELIVERED"];

export async function advanceOrderTrackingForOrder(orderId: string): Promise<void> {
  const order = await prisma.order.findUnique({ where: { id: orderId }, select: { id: true, mockSwiggyRef: true, status: true } });
  if (!order || order.status === "DELIVERED" || order.status === "CANCELLED") return;
  const remote = await getMcpClient().getOrderStatus({ orderRef: order.mockSwiggyRef });
  const targetIndex = trackingPath.indexOf(remote.status as CartStatus);
  if (targetIndex < 0) return;
  const events = await prisma.$transaction(async (tx) => {
    const fresh = await tx.order.findUnique({ where: { id: order.id }, include: { cart: true } });
    if (!fresh || fresh.status !== order.status) return [];
    const currentIndex = trackingPath.indexOf(fresh.cart.status as CartStatus);
    if (currentIndex < 0 || targetIndex <= currentIndex) return [];
    const transitions: Awaited<ReturnType<typeof persistCartTransition>>[] = [];
    const nextStatuses = trackingPath.slice(currentIndex + 1, targetIndex + 1);
    for (const next of nextStatuses) {
      transitions.push(await persistCartTransition(tx, fresh.cart, next, { now: Date.now(), actorId: "system" }));
      fresh.cart.status = next;
      fresh.cart.version += 1;
    }
    const additions = nextStatuses.map((status) => ({ status, at: remote.updatedAt }));
    const timeline = Array.isArray(fresh.timeline) ? [...fresh.timeline, ...additions] : additions;
    await tx.order.update({ where: { id: fresh.id }, data: { status: remote.status, timeline, ...(remote.status === "DELIVERED" ? { deliveredAt: new Date(remote.updatedAt) } : {}) } });
    if (remote.status === "DELIVERED" && fresh.batchId) {
      const incomplete = await tx.order.count({ where: { batchId: fresh.batchId, status: { not: "DELIVERED" } } });
      if (incomplete === 1) await tx.batch.update({ where: { id: fresh.batchId }, data: { status: "DELIVERED" } });
    }
    return transitions;
  });
  for (const event of events) publishCartEvent({ ...event, type: "cart.order" });
}

async function advanceOrderTracking(): Promise<void> {
  const openOrders = await prisma.order.findMany({ where: { status: { in: ["PLACED", "PREPARING", "PICKED_UP"] } }, select: { id: true }, take: 100 });
  for (const order of openOrders) await advanceOrderTrackingForOrder(order.id);
}

async function settleDeliveredRewards(): Promise<void> {
  const delivered = await prisma.order.findMany({ where: { status: "DELIVERED" }, include: { cart: { include: { participants: true } } }, take: 200 });
  for (const order of delivered) {
    await prisma.$transaction(async (tx) => {
      for (const participant of order.cart.participants.filter((entry) => entry.paymentStatus === "PAID")) {
        const host = participant.userId === order.cart.hostUserId;
        const key = host ? "CART_HOST_COMPLETED" : "CART_JOINED";
        await awardConfiguredReward(tx, participant.userId, key, `cart-completed:${order.cartId}:${participant.userId}`, host ? "Hosted a completed shared cart" : "Joined a completed shared cart", order.cartId);
      }
    });
  }
}

async function refreshForecasts(): Promise<void> {
  const now = new Date();
  const slotStart = new Date(Math.ceil(now.getTime() / (30 * 60_000)) * 30 * 60_000);
  const hostels = await prisma.hostel.findMany({ include: { campus: { select: { id: true } } } });
  const mealTypes: MealType[] = ["BREAKFAST", "LUNCH", "SNACKS", "DINNER"];
  for (const hostel of hostels) for (const mealType of mealTypes) {
    const history = await prisma.orderHistory.findMany({ where: { hostelId: hostel.id, mealType }, orderBy: { slotStart: "asc" }, take: 56 });
    const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const menu = await prisma.messMenu.findFirst({ where: { hostelId: hostel.id, date: today, mealType, status: "VERIFIED", isDeleted: false }, include: { votes: { select: { tasteRating: true } } } });
    const tasteRating = menu?.votes.length ? menu.votes.reduce((sum, vote) => sum + vote.tasteRating, 0) / menu.votes.length : undefined;
    const eventRow = await prisma.campusEvent.findFirst({ where: { campusId: hostel.campusId, status: "VERIFIED", isDeleted: false, startsAt: { lte: new Date(slotStart.getTime() + 7 * 24 * 60 * 60_000) }, endsAt: { gte: slotStart }, OR: [{ hostelScope: null }, { hostelScope: hostel.id }] }, orderBy: { expectedParticipants: "desc" } });
    const event = eventRow && (eventRow.type === "EXAM" || eventRow.type === "CLUB_EVENT" || eventRow.type === "FEST") ? { type: eventRow.type as "EXAM" | "CLUB_EVENT" | "FEST", expectedParticipants: eventRow.expectedParticipants } : undefined;
    const minutesFromCurfew = hostel.gateCurfewTime ? minutesUntilLocalCurfew(hostel.gateCurfewTime, slotStart) : undefined;
    const forecast = forecastDemand({ history: history.map((row) => row.orderCount), mealType, ...(tasteRating !== undefined ? { messTasteRating: tasteRating } : {}), ...(event ? { event } : {}), ...(minutesFromCurfew !== undefined ? { minutesFromCurfew } : {}), weatherFactor: 1 });
    await prisma.forecastSnapshot.upsert({ where: { hostelId_mealType_slotStart: { hostelId: hostel.id, mealType, slotStart } }, update: { pointEstimate: forecast.pointEstimate, lower80: forecast.lower80, upper80: forecast.upper80, confidence: forecast.confidence, factors: forecast.factors }, create: { hostelId: hostel.id, mealType, slotStart, pointEstimate: forecast.pointEstimate, lower80: forecast.lower80, upper80: forecast.upper80, confidence: forecast.confidence, factors: forecast.factors } });
  }
}

async function refreshPreprepSignals(): Promise<void> {
  const now = new Date();
  const threshold = await readOpsNumber("PREPREP_MIN_CONFIDENCE", DEFAULT_CONFIG.prepSignalMinConfidence);
  const forecasts = await prisma.forecastSnapshot.findMany({ where: { slotStart: { gte: now, lte: new Date(now.getTime() + 90 * 60_000) }, confidence: { gte: threshold } }, take: 100 });
  for (const forecast of forecasts) {
    const carts = await prisma.sharedCart.findMany({
      where: { hostelId: forecast.hostelId, status: "OPEN", opensAt: { lte: new Date(forecast.slotStart.getTime() + 30 * 60_000) }, closesAt: { gte: forecast.slotStart } },
      include: { participants: { select: { id: true } }, items: { include: { menuItem: { select: { id: true } } } } },
      take: 100,
    });
    const grouped = new Map<string, { items: Record<string, number>; participantCount: number }>();
    for (const cart of carts) {
      const group = grouped.get(cart.restaurantId) ?? { items: {}, participantCount: 0 };
      group.participantCount += cart.participants.length;
      for (const item of cart.items) group.items[item.menuItemId] = (group.items[item.menuItemId] ?? 0) + item.qty;
      grouped.set(cart.restaurantId, group);
    }
    for (const [restaurantId, demand] of grouped) {
      const totalQty = Object.values(demand.items).reduce((sum, qty) => sum + qty, 0);
      if (totalQty === 0) continue;
      const forecastOrders = Math.max(0, forecast.pointEstimate - demand.participantCount);
      const forecastUnits: Record<string, number> = {};
      const confidence: Record<string, number> = {};
      for (const [itemId, quantity] of Object.entries(demand.items)) {
        forecastUnits[itemId] = Math.floor(forecastOrders * quantity / totalQty);
        confidence[itemId] = forecast.confidence;
      }
      const recommendations = generatePreprepRecommendations(demand.items, forecastUnits, confidence, forecast.slotStart.getTime(), threshold);
      await prisma.$transaction(async (tx) => {
        for (const recommendation of recommendations) await tx.preprepSignal.upsert({
          where: { restaurantId_itemId_forecastWindow: { restaurantId, itemId: recommendation.itemId, forecastWindow: new Date(recommendation.forecastWindow) } },
          update: { qty: recommendation.quantity, confidence: recommendation.confidence, status: "ADVISORY" },
          create: { restaurantId, itemId: recommendation.itemId, qty: recommendation.quantity, confidence: recommendation.confidence, forecastWindow: new Date(recommendation.forecastWindow), status: "ADVISORY" },
        });
      });
    }
  }
}

async function dispatchPaidCarts(): Promise<void> {
  const locked = await prisma.sharedCart.findMany({ where: { status: "LOCKED", batchId: null }, select: { id: true }, orderBy: { lockedAt: "asc" }, take: 100 });
  for (const cart of locked) await assignEligibleCartsToBatches(cart.id);
}

async function sendForecastNudges(): Promise<void> {
  const now = new Date();
  const snapshots = await prisma.forecastSnapshot.findMany({ where: { slotStart: { gte: now, lte: new Date(now.getTime() + 60 * 60_000) }, confidence: { gte: DEFAULT_CONFIG.prepSignalMinConfidence } }, include: { hostel: true }, take: 100 });
  for (const snapshot of snapshots) {
    if (snapshot.pointEstimate < 20) continue;
    const students = await prisma.user.findMany({ where: { hostelId: snapshot.hostelId, role: "STUDENT", verified: true }, select: { id: true, notificationPrefs: true, preferences: true } });
    for (const student of students) {
      const notifications = typeof student.notificationPrefs === "object" && student.notificationPrefs !== null && !Array.isArray(student.notificationPrefs) ? student.notificationPrefs : {};
      const preferences = typeof student.preferences === "object" && student.preferences !== null && !Array.isArray(student.preferences) ? student.preferences : {};
      const dedupeKey = `nudge:${snapshot.id}:${student.id}`;
      const existing = await prisma.notification.findUnique({ where: { dedupeKey }, select: { id: true } });
      if (existing) continue;
      const localNow = new Date(now.getTime() + 330 * 60_000);
      const localDayStart = new Date(Date.UTC(localNow.getUTCFullYear(), localNow.getUTCMonth(), localNow.getUTCDate()) - 330 * 60_000);
      const sentToday = await prisma.notification.count({ where: { userId: student.id, type: "DEMAND_NUDGE", createdAt: { gte: localDayStart } } });
      const quietStart = "quietHoursStart" in preferences && typeof preferences.quietHoursStart === "string" ? preferences.quietHoursStart : "22:00";
      const quietEnd = "quietHoursEnd" in preferences && typeof preferences.quietHoursEnd === "string" ? preferences.quietHoursEnd : "08:00";
      const localClock = `${String(localNow.getUTCHours()).padStart(2, "0")}:${String(localNow.getUTCMinutes()).padStart(2, "0")}`;
      const quiet = quietStart > quietEnd ? localClock >= quietStart || localClock < quietEnd : localClock >= quietStart && localClock < quietEnd;
      const last = await prisma.notification.findFirst({ where: { userId: student.id, type: "DEMAND_NUDGE" }, orderBy: { createdAt: "desc" }, select: { createdAt: true } });
      const decision = shouldSendNudge({
        optedIn: "signals" in notifications && notifications.signals === true,
        forecastSpike: snapshot.pointEstimate >= 20,
        sentToday,
        dailyCap: "dailyNudgeCap" in notifications && typeof notifications.dailyNudgeCap === "number" ? notifications.dailyNudgeCap : DEFAULT_CONFIG.nudgeDailyCap,
        quietHours: quiet,
        ...(last ? { lastSentAt: last.createdAt.getTime() } : {}),
        now: now.getTime(),
        cooldownMs: DEFAULT_CONFIG.nudgeCooldownHours * 60 * 60_000,
      });
      if (!decision.send) continue;
      const reason = Array.isArray(snapshot.factors) ? snapshot.factors.map((factor) => typeof factor === "object" && factor !== null && "explanation" in factor ? String(factor.explanation) : "").filter(Boolean).slice(0, 1).join("; ") : "Campus demand is expected to rise soon";
      await prisma.notification.create({ data: { userId: student.id, type: "DEMAND_NUDGE", title: `A ${snapshot.mealType.toLowerCase()} rush is expected`, body: `${reason || "Campus demand is expected to rise soon"}. Start or join a hostel cart.`, dedupeKey } });
    }
  }
}

export function startJobs(runner: JobRunner = new InProcessJobRunner()): JobRunner {
  const globalJobs = globalThis as typeof globalThis & { campusShareJobs?: JobRunner };
  if (globalJobs.campusShareJobs) return globalJobs.campusShareJobs;
  runner.schedule("cart-expiry", "* * * * *", expireOpenCarts);
  runner.schedule("payment-timeout", "* * * * *", expirePaymentWindows);
  runner.schedule("order-tracking", "* * * * *", advanceOrderTracking);
  runner.schedule("batch-dispatch", "*/2 * * * *", dispatchPaidCarts);
  runner.schedule("forecast-refresh", "*/30 * * * *", refreshForecasts);
  runner.schedule("preprep-refresh", "*/10 * * * *", refreshPreprepSignals);
  runner.schedule("nudge-delivery", "*/15 * * * *", sendForecastNudges);
  runner.schedule("reward-settlement", "*/5 * * * *", settleDeliveredRewards);
  globalJobs.campusShareJobs = runner;
  console.info(JSON.stringify({ event: "jobs.started", scheduler: "in-process", timezone: "UTC" }));
  return runner;
}

