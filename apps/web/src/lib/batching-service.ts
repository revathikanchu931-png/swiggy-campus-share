import { optimizeBatches, DEFAULT_CONFIG } from "@campus-share/core";
import { prisma } from "@campus-share/db";
import { z } from "zod";
import { readOpsNumber } from "./ops-config";

const DropPointSchema = z.object({ label: z.string(), lat: z.number(), lng: z.number() });

export async function assignEligibleCartsToBatches(targetCartId: string): Promise<string | null> {
  const target = await prisma.sharedCart.findUnique({ where: { id: targetCartId }, select: { restaurantId: true } });
  if (!target) return null;
  const [windowMinutes, radiusMeters, maxItems, maxWeight, maxWait, riderCost] = await Promise.all([
    readOpsNumber("BATCH_WINDOW_MINUTES", DEFAULT_CONFIG.batchWindowMinutes),
    readOpsNumber("BATCH_DROP_RADIUS_METERS", DEFAULT_CONFIG.batchDropRadiusMeters),
    readOpsNumber("BATCH_MAX_ITEMS", DEFAULT_CONFIG.batchMaxItems),
    readOpsNumber("BATCH_MAX_WEIGHT_GRAMS", DEFAULT_CONFIG.batchMaxWeightGrams),
    readOpsNumber("BATCH_MAX_WAIT_MINUTES", DEFAULT_CONFIG.batchMaxWaitMinutes),
    readOpsNumber("RIDER_COST_PER_TRIP_PAISE", 3500),
  ]);
  return prisma.$transaction(async (tx) => {
    const rows = await tx.sharedCart.findMany({ where: { restaurantId: target.restaurantId, status: "LOCKED", batchId: null }, include: { hostel: { select: { id: true, clusterKey: true } }, participants: true, items: { include: { menuItem: { select: { weightGrams: true } } } } }, orderBy: { lockedAt: "asc" }, take: 200 });
    const eligible = rows.filter((cart) => cart.participants.length >= cart.minParticipants && cart.participants.every((participant) => participant.paymentStatus === "PAID") && Boolean(cart.lockedAt));
    const inputs = eligible.flatMap((cart) => {
      const point = DropPointSchema.safeParse(cart.dropPoint);
      if (!point.success || !cart.lockedAt) return [];
      const soloDeliveryCostPaise = cart.participants.length * riderCost;
      return [{ id: cart.id, restaurantId: cart.restaurantId, lockedAt: cart.lockedAt.getTime(), dropPoint: { lat: point.data.lat, lng: point.data.lng, label: point.data.label }, ...(cart.hostel.clusterKey ? { clusterKey: cart.hostel.clusterKey } : {}), itemCount: cart.items.reduce((sum, item) => sum + item.qty, 0), weightGrams: cart.items.reduce((sum, item) => sum + item.menuItem.weightGrams * item.qty, 0), orderValuePaise: cart.participants.reduce((sum, participant) => sum + participant.paidPaise, 0), soloDeliveryCostPaise }];
    });
    const groups = optimizeBatches(inputs, { windowMinutes, maxDropDistanceMeters: radiusMeters, maxItems, maxWeightGrams: maxWeight, maxWaitMinutes: maxWait, riderTripCostPaise: riderCost });
    for (const group of groups) {
      if (!group.cartIds.includes(targetCartId)) continue;
      const fingerprint = `batch:${[...group.cartIds].sort().join(":")}`;
      const existing = await tx.batch.findUnique({ where: { idempotencyKey: fingerprint } });
      const firstCart = eligible.find((cart) => cart.id === group.cartIds[0]);
      const point = firstCart ? DropPointSchema.safeParse(firstCart.dropPoint) : null;
      if (!firstCart || !point?.success) return null;
      const batch = existing ?? await tx.batch.create({ data: { restaurantId: target.restaurantId, status: "PLANNED", windowStart: new Date(group.earliestLockedAt), windowEnd: new Date(group.latestLockedAt), dropZone: { lat: point.data.lat, lng: point.data.lng, hostelIds: eligible.filter((cart) => group.cartIds.includes(cart.id)).map((cart) => cart.hostelId) }, riderRef: group.riderAssignment, idempotencyKey: fingerprint, metrics: { ordersPerRiderTrip: group.ordersPerRiderTrip, estimatedRiderCostSavedPaise: group.estimatedRiderCostSavedPaise, kitchenLoadSmoothingScore: group.kitchenLoadSmoothingScore, itemCount: group.itemCount, weightGrams: group.weightGrams } } });
      for (const cartId of group.cartIds) {
        const cart = eligible.find((entry) => entry.id === cartId);
        if (!cart) continue;
        const updated = await tx.sharedCart.updateMany({ where: { id: cart.id, version: cart.version, status: "LOCKED", batchId: null }, data: { batchId: batch.id, version: { increment: 1 } } });
        if (updated.count !== 1) continue;
        await tx.auditLog.create({ data: { entityType: "SharedCart", entityId: cart.id, action: "CART_BATCH_ASSIGNED", details: { batchId: batch.id, riderRef: batch.riderRef } } });
      }
      return batch.id;
    }
    return null;
  });
}

