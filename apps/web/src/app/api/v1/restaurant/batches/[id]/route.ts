import { prisma } from "@campus-share/db";
import { api, ApiError, readJson } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { RestaurantBatchAcceptSchema } from "@/lib/api-contracts";

export const PATCH = api<{ params: { id: string } }>(async (request, { params }) => {
  const user = await requireUser(request, ["RESTAURANT"]);
  if (!user.restaurantId) throw new ApiError(409, "RESTAURANT_NOT_LINKED", "This partner account is not linked to a restaurant");
  const restaurantId = user.restaurantId;
  await readJson(request, RestaurantBatchAcceptSchema);
  const result = await prisma.$transaction(async (tx) => {
    const batch = await tx.batch.findFirst({ where: { id: params.id, restaurantId }, include: { carts: { select: { id: true } }, restaurant: { select: { capacityPerSlot: true } } } });
    if (!batch) throw new ApiError(404, "BATCH_NOT_FOUND", "This incoming batch is unavailable");
    if (batch.status !== "PLANNED") throw new ApiError(409, "BATCH_ALREADY_REVIEWED", "This batch is no longer awaiting confirmation");
    const overlapping = await tx.batch.findMany({ where: { restaurantId, id: { not: batch.id }, status: { in: ["PLANNED", "ACCEPTED"] }, windowStart: { lte: batch.windowEnd }, windowEnd: { gte: batch.windowStart } }, include: { carts: { select: { id: true } } } });
    const load = batch.carts.length + overlapping.reduce((sum, entry) => sum + entry.carts.length, 0);
    if (load > batch.restaurant.capacityPerSlot) throw new ApiError(409, "CAPACITY_EXCEEDED", `This slot would carry ${load} carts, above the set capacity of ${batch.restaurant.capacityPerSlot}`);
    const updated = await tx.batch.update({ where: { id: batch.id }, data: { status: "ACCEPTED" } });
    await tx.auditLog.create({ data: { userId: user.id, entityType: "Batch", entityId: batch.id, action: "RESTAURANT_BATCH_ACCEPTED", details: { cartCount: batch.carts.length, capacityPerSlot: batch.restaurant.capacityPerSlot } } });
    return updated;
  });
  return { id: result.id, status: result.status };
});

