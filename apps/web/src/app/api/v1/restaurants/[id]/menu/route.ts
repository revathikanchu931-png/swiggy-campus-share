import { prisma } from "@campus-share/db";
import { api, ApiError } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { getMcpClient } from "@/lib/mcp";

export const GET = api<{ params: { id: string } }>(async (request, { params }) => {
  const user = await requireUser(request);
  if (!user.hostelId) throw new ApiError(409, "ONBOARDING_REQUIRED", "Choose your hostel before browsing menus");
  const restaurant = await prisma.restaurant.findUnique({ where: { id: params.id }, include: { menuItems: { where: { available: true }, orderBy: { name: "asc" }, select: { id: true, name: true, description: true, pricePaise: true, prepMinutes: true, category: true, veg: true, weightGrams: true, available: true } } } });
  if (!restaurant) throw new ApiError(404, "RESTAURANT_NOT_FOUND", "Restaurant is not available");
  const hostel = await prisma.hostel.findUniqueOrThrow({ where: { id: user.hostelId }, select: { dropPointLat: true, dropPointLng: true } });
  const availability = await getMcpClient().getServiceability({ campusId: user.campusId, restaurantId: restaurant.id, lat: hostel.dropPointLat, lng: hostel.dropPointLng });
  if (!availability.serviceable) throw new ApiError(422, "NOT_SERVICEABLE", "Restaurant does not deliver to this campus");
  const liveItems = await getMcpClient().getMenu({ restaurantId: restaurant.id });
  const liveById = new Map(liveItems.map((item) => [item.id, item]));
  return { restaurant: { id: restaurant.id, name: restaurant.name, etaMinutes: availability.etaMinutes, minimumPaise: restaurant.minimumPaise }, items: restaurant.menuItems.flatMap((item) => {
    const live = liveById.get(item.id);
    if (!live) return [];
    return [{ id: item.id, name: live.name, description: item.description, pricePaise: live.pricePaise, prepMinutes: live.prepMinutes, category: live.category, veg: live.veg, weightGrams: live.weightGrams, available: live.available, priceChanged: live.pricePaise !== item.pricePaise }];
  }) };
});

