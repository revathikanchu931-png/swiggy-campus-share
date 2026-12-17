import { prisma } from "@campus-share/db";
import { api, ApiError, readJson } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { RestaurantCapacitySchema } from "@/lib/api-contracts";

export const PATCH = api(async (request) => {
  const user = await requireUser(request, ["RESTAURANT"]);
  if (!user.restaurantId) throw new ApiError(409, "RESTAURANT_NOT_LINKED", "This partner account is not linked to a restaurant");
  const input = await readJson(request, RestaurantCapacitySchema);
  const restaurant = await prisma.$transaction(async (tx) => {
    const updated = await tx.restaurant.update({ where: { id: user.restaurantId! }, data: { capacityPerSlot: input.capacityPerSlot } });
    await tx.auditLog.create({ data: { userId: user.id, entityType: "Restaurant", entityId: updated.id, action: "RESTAURANT_CAPACITY_UPDATED", details: { capacityPerSlot: input.capacityPerSlot } } });
    return updated;
  });
  return { restaurantId: restaurant.id, capacityPerSlot: restaurant.capacityPerSlot };
});

