import { calculateEconomics, DEFAULT_CONFIG } from "@campus-share/core";
import { prisma } from "@campus-share/db";
import { api } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { cartResponse } from "@/lib/cart-view";
import { readOpsNumber } from "@/lib/ops-config";

export const GET = api(async (request) => {
  await requireUser(request, ["SWIGGY_OPS"]);
  const cutoff = new Date(Date.now() - 28 * 24 * 60 * 60_000);
  const [orders, openedCarts, abandonedCarts, prep, history, deliveryCost, rewardPaise, cacPaise] = await Promise.all([
    prisma.order.findMany({ where: { status: "DELIVERED", placedAt: { gte: cutoff } }, include: { cart: { select: { batchId: true, participants: { select: { userId: true } } } } }, orderBy: { placedAt: "desc" }, take: 1000 }),
    prisma.sharedCart.count({ where: { createdAt: { gte: cutoff } } }),
    prisma.sharedCart.count({ where: { createdAt: { gte: cutoff }, status: { in: ["EXPIRED_UNDERFILLED", "CANCELLED", "FAILED_PAYMENT"] } } }),
    prisma.preprepSignal.findMany({ where: { forecastWindow: { lte: new Date() }, actualQty: { not: null } }, select: { qty: true, actualQty: true } }),
    prisma.orderHistory.findMany({ where: { slotStart: { gte: cutoff } }, include: { hostel: { select: { name: true } } }, orderBy: { slotStart: "desc" }, take: 1000 }),
    readOpsNumber("RIDER_COST_PER_TRIP_PAISE", 3500),
    prisma.rewardLedger.aggregate({ where: { type: "REDEMPTION", points: { lt: 0 }, createdAt: { gte: cutoff } }, _sum: { points: true } }),
    readOpsNumber("CAC_PER_STUDENT_PAISE", 0),
  ]);
  const views = await Promise.all(orders.map((order) => cartResponse(order.cartId)));
  const solo = views.flatMap((view) => view.fees.participants.map((participant) => participant.soloReferencePaise));
  const shared = views.flatMap((view) => view.participants.filter((participant) => participant.paymentStatus === "PAID").map((participant) => participant.paidPaise));
  const trips = new Set(orders.map((order) => order.cart.batchId ?? order.id)).size;
  const activeStudents = new Set(orders.flatMap((order) => order.cart.participants.map((participant) => participant.userId))).size;
  const prepAccurate = prep.filter((signal) => signal.actualQty !== null && Math.abs(signal.qty - signal.actualQty) <= Math.max(1, signal.actualQty * 0.2)).length;
  const averageSlotOrderCount = history.length ? history.reduce((sum, row) => sum + row.orderCount, 0) / history.length : 0;
  const kitchenPeak = history.reduce((peak, row) => Math.max(peak, row.orderCount), 0);
  const platformRevenue = views.reduce((sum, view) => sum + view.fees.platformPaise, 0);
  const paymentCost = await readOpsNumber("PAYMENT_COST_PER_ORDER_PAISE", 0);
  const contribution = platformRevenue - trips * deliveryCost - orders.length * paymentCost;
  const rewardCost = Math.abs(rewardPaise._sum.points ?? 0) * DEFAULT_CONFIG.pointsToPaise;
  const gov = views.reduce((sum, view) => sum + view.fees.totalPaise + view.fees.rewardPaise, 0);
  const metrics = calculateEconomics({
    soloStudentCostPaise: solo,
    sharedStudentCostPaise: shared,
    orderValuesPaise: orders.map((order) => order.totalPaise),
    deliveredOrders: orders.length,
    riderTrips: trips,
    deliveryCostPaise: trips * deliveryCost,
    activeStudents,
    windowWeeks: 4,
    completedCarts: orders.length,
    openedCarts,
    abandonedCarts,
    prepPredictions: prep.length,
    prepAccuratePredictions: prepAccurate,
    kitchenPeakOrders: kitchenPeak,
    kitchenAverageOrders: averageSlotOrderCount,
    contributionPaise: contribution,
    rewardCostPaise: rewardCost,
    govPaise: gov,
    customerAcquisitionCostPerStudentPaise: cacPaise,
  });
  const heatmap = history.map((row) => ({ hostel: row.hostel.name, mealType: row.mealType, slotStart: row.slotStart.toISOString(), orders: row.orderCount }));
  return { metrics, heatmap, source: { windowStart: cutoff.toISOString(), deliveredOrders: orders.length, prepPredictions: prep.length, openedCarts }, costModel: { riderCostPerTripPaise: deliveryCost, paymentCostPerOrderPaise: paymentCost, acquisitionCostPerStudentPaise: cacPaise } };
});

