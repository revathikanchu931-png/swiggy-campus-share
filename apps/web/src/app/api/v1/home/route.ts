import { forecastDemand, minutesUntilLocalCurfew, rankOpenCarts, type MealType } from "@campus-share/core";
import { prisma } from "@campus-share/db";
import { api, ApiError } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { cartResponse, FeeScheduleSchema } from "@/lib/cart-view";
import { DEFAULT_CONFIG } from "@campus-share/core";

function localDateKey(date: Date): string {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function mealForHour(hour: number): MealType {
  if (hour < 10) return "BREAKFAST";
  if (hour < 14) return "LUNCH";
  if (hour < 17) return "SNACKS";
  return "DINNER";
}

export const GET = api(async (request) => {
  const user = await requireUser(request);
  if (!user.hostelId) throw new ApiError(409, "ONBOARDING_REQUIRED", "Choose your hostel to see your campus pulse");
  const hostel = await prisma.hostel.findUnique({ where: { id: user.hostelId }, include: { campus: { select: { name: true } } } });
  if (!hostel) throw new ApiError(404, "HOSTEL_NOT_FOUND", "Your hostel is no longer available");
  const now = new Date();
  const localNow = new Date(now.getTime() + 330 * 60_000);
  const mealType = mealForHour(localNow.getUTCHours());
  const slotStart = new Date(Math.ceil(now.getTime() / (30 * 60_000)) * 30 * 60_000);
  const today = new Date(`${localDateKey(now)}T00:00:00.000Z`);
  const [historyRows, menus, event, savedForecast, carts, events] = await Promise.all([
    prisma.orderHistory.findMany({ where: { hostelId: hostel.id, mealType }, orderBy: { slotStart: "desc" }, take: 56, select: { orderCount: true } }),
    prisma.messMenu.findMany({ where: { hostelId: hostel.id, date: today, isDeleted: false }, include: { votes: { select: { tasteRating: true } } }, orderBy: { mealType: "asc" } }),
    prisma.campusEvent.findFirst({ where: { campusId: user.campusId, status: "VERIFIED", isDeleted: false, startsAt: { lte: new Date(slotStart.getTime() + 7 * 24 * 60 * 60_000) }, endsAt: { gte: slotStart }, OR: [{ hostelScope: null }, { hostelScope: hostel.id }] }, orderBy: { expectedParticipants: "desc" } }),
    prisma.forecastSnapshot.findFirst({ where: { hostelId: hostel.id, mealType, slotStart: { gte: now } }, orderBy: { slotStart: "asc" } }),
    prisma.sharedCart.findMany({ where: { hostelId: hostel.id, status: "OPEN", closesAt: { gt: now } }, include: { restaurant: { select: { cuisines: true } }, participants: { select: { userId: true } }, items: { include: { menuItem: { select: { pricePaise: true } } } } }, orderBy: { closesAt: "asc" }, take: 20 }),
    prisma.campusEvent.findMany({ where: { campusId: user.campusId, status: "VERIFIED", isDeleted: false, startsAt: { gte: now, lte: new Date(now.getTime() + 14 * 24 * 60 * 60_000) }, OR: [{ hostelScope: null }, { hostelScope: hostel.id }] }, orderBy: { startsAt: "asc" }, take: 6 }),
  ]);
  const menu = menus.find((entry) => entry.mealType === mealType) ?? menus.find((entry) => entry.mealType === "DINNER") ?? null;
  const tasteRating = menu?.votes.length ? Number((menu.votes.reduce((sum, vote) => sum + vote.tasteRating, 0) / menu.votes.length).toFixed(1)) : undefined;
  const eventInput = event && (event.type === "EXAM" || event.type === "CLUB_EVENT" || event.type === "FEST") ? { type: event.type as "EXAM" | "CLUB_EVENT" | "FEST", expectedParticipants: event.expectedParticipants } : undefined;
  const minutesFromCurfew = hostel.gateCurfewTime ? minutesUntilLocalCurfew(hostel.gateCurfewTime, slotStart) : undefined;
  const computed = forecastDemand({ history: historyRows.map((row) => row.orderCount).reverse(), mealType, ...(tasteRating !== undefined ? { messTasteRating: tasteRating } : {}), ...(eventInput ? { event: eventInput } : {}), ...(minutesFromCurfew !== undefined ? { minutesFromCurfew } : {}), weatherFactor: 1 });
  const forecast = savedForecast ? { pointEstimate: savedForecast.pointEstimate, lower80: savedForecast.lower80, upper80: savedForecast.upper80, confidence: savedForecast.confidence, factors: savedForecast.factors } : computed;
  const cuisinePreferences = typeof user.hostelId === "string" ? await prisma.user.findUnique({ where: { id: user.id }, select: { preferences: true } }) : null;
  const preferences = cuisinePreferences?.preferences && typeof cuisinePreferences.preferences === "object" && !Array.isArray(cuisinePreferences.preferences) ? cuisinePreferences.preferences : {};
  const cuisines = "cuisines" in preferences && Array.isArray(preferences.cuisines) ? preferences.cuisines.filter((value): value is string => typeof value === "string") : [];
  const affinity = Object.fromEntries(carts.map((cart) => [cart.restaurantId, cart.participants.some((participant) => participant.userId === user.id) ? 4 : 0]));
  const ranked = rankOpenCarts(carts.flatMap((cart) => {
    const schedule = FeeScheduleSchema.safeParse(cart.feeSnapshot);
    const subtotal = cart.items.reduce((sum, item) => sum + item.qty * item.menuItem.pricePaise, 0);
    const delivery = schedule.success ? schedule.data.deliveryBasePaise : DEFAULT_CONFIG.feeDeliveryBasePaise;
    const savedPaise = Math.max(0, delivery - Math.ceil(delivery / Math.max(1, cart.participants.length)));
    const restaurantCuisines = Array.isArray(cart.restaurant.cuisines) ? cart.restaurant.cuisines.filter((value): value is string => typeof value === "string") : [];
    return cart.closesAt ? [{ id: cart.id, closesAt: cart.closesAt.getTime(), restaurantId: cart.restaurantId, cuisinePreferences: cuisines, restaurantCuisines, savingsEstimatePaise: subtotal > 0 ? savedPaise : 0 }] : [];
  }), now.getTime(), affinity);
  const openCarts = await Promise.all(ranked.slice(0, 6).map((candidate) => cartResponse(candidate.id)));
  const todayMenus = menus.map((entry) => ({ id: entry.id, mealType: entry.mealType, items: Array.isArray(entry.items) ? entry.items.filter((item): item is string => typeof item === "string") : [], status: entry.status, rating: entry.votes.length ? Number((entry.votes.reduce((sum, vote) => sum + vote.tasteRating, 0) / entry.votes.length).toFixed(1)) : null, voteCount: entry.votes.length }));
  return {
    campusName: hostel.campus.name,
    hostel: { id: hostel.id, name: hostel.name, gateCurfewTime: hostel.gateCurfewTime, dropPointLabel: hostel.dropPointLabel },
    mealType,
    forecast: { ...forecast, slotStart: slotStart.toISOString() },
    messMenu: todayMenus,
    events: events.map((entry) => ({ id: entry.id, type: entry.type, title: entry.title, startsAt: entry.startsAt.toISOString(), endsAt: entry.endsAt.toISOString(), expectedParticipants: entry.expectedParticipants })),
    nextEvent: event ? { id: event.id, type: event.type, title: event.title, startsAt: event.startsAt.toISOString(), expectedParticipants: event.expectedParticipants } : null,
    openCarts,
  };
});

