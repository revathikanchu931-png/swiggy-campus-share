import { z } from "zod";
import { prisma } from "@campus-share/db";
import { api, ApiError } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { getMcpClient } from "@/lib/mcp";

const QuerySchema = z.object({ query: z.string().trim().max(100).optional(), cuisine: z.string().trim().max(40).optional(), vegOnly: z.enum(["true", "false"]).optional() });

export const GET = api(async (request) => {
  const user = await requireUser(request);
  if (!user.hostelId) throw new ApiError(409, "ONBOARDING_REQUIRED", "Choose your hostel before browsing restaurants");
  const query = QuerySchema.parse(Object.fromEntries(request.nextUrl.searchParams));
  const hostel = await prisma.hostel.findUnique({ where: { id: user.hostelId }, select: { dropPointLat: true, dropPointLng: true } });
  if (!hostel) throw new ApiError(409, "HOSTEL_REQUIRED", "Choose an available hostel before browsing restaurants");
  const candidates = await getMcpClient().searchRestaurants({ campusId: user.campusId, ...(query.query ? { query: query.query } : {}), ...(query.cuisine ? { cuisine: query.cuisine } : {}), vegOnly: query.vegOnly === "true" });
  const records = await prisma.restaurant.findMany({ where: { id: { in: candidates.map((restaurant) => restaurant.id) }, serviceable: true }, include: { menuItems: { where: { available: true }, select: { pricePaise: true, veg: true } } }, orderBy: { name: "asc" }, take: 50 });
  const serviceability = await Promise.all(records.map((restaurant) => getMcpClient().getServiceability({ campusId: user.campusId, restaurantId: restaurant.id, lat: hostel.dropPointLat, lng: hostel.dropPointLng })));
  return records.flatMap((restaurant, index) => {
    if (!serviceability[index]?.serviceable) return [];
    const cuisines = Array.isArray(restaurant.cuisines) ? restaurant.cuisines.filter((cuisine): cuisine is string => typeof cuisine === "string") : [];
    return [{ id: restaurant.id, name: restaurant.name, cuisines, rating: restaurant.rating, etaMinutes: serviceability[index]?.etaMinutes ?? restaurant.etaMinutes, minimumPaise: restaurant.minimumPaise, menuItemCount: restaurant.menuItems.length, lowestPricePaise: restaurant.menuItems.length ? Math.min(...restaurant.menuItems.map((item) => item.pricePaise)) : null, vegetarianOptions: restaurant.menuItems.some((item) => item.veg) }];
  });
});

